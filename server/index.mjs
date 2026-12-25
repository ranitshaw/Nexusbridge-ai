import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadStore, saveStore, resetStore, sanitizeStateForClient } from './store.mjs';
import { buildAssistantPlan, executeOrchestratedRun } from './orchestrator.mjs';
import {
  assertSafePublicHttpUrl,
  createCorsOptions,
  createRateLimiter,
  noStoreApiHeaders,
  pickFields,
  securityHeaders,
} from './security.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);
const MAX_SSE_CLIENTS = 50;
const UNSAFE_STDIO_RE = /[;&|`$<>]/;

export const app = express();
app.disable('x-powered-by');
if (process.env.VERCEL) {
  app.set('trust proxy', 1);
}
app.use(securityHeaders);
app.use(cors(createCorsOptions()));
app.use(express.json({ limit: '512kb' }));
app.use('/api', noStoreApiHeaders);
app.use('/api', createRateLimiter({ windowMs: 60_000, max: 200 }));

const sseClients = new Set();
function emitEvent(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function asyncRoute(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'nexus-ai-bridge', timestamp: new Date().toISOString() });
});

app.get('/api/events', (req, res) => {
  if (sseClients.size >= MAX_SSE_CLIENTS) {
    return res.status(503).json({ error: 'Too many active event stream connections' });
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`retry: 15000\nevent: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.add(res);

  const timer = process.env.VERCEL
    ? setTimeout(() => {
        sseClients.delete(res);
        res.end();
      }, 20_000)
    : null;

  req.on('close', () => {
    if (timer) clearTimeout(timer);
    sseClients.delete(res);
  });
});

app.get(
  '/api/state',
  asyncRoute(async (_req, res) => {
    const state = await loadStore();
    res.json(sanitizeStateForClient(state));
  })
);

app.post(
  '/api/state/reset',
  asyncRoute(async (_req, res) => {
    const fresh = await resetStore();
    emitEvent('state:updated', { reason: 'reset' });
    res.json(sanitizeStateForClient(fresh));
  })
);

app.patch(
  '/api/settings',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const safePatch = pickFields(req.body, [
      'assistantMode',
      'defaultContinuationMode',
      'autoFailover',
      'officeTheme',
    ]);
    if (
      safePatch.assistantMode !== undefined &&
      !['autopilot', 'copilot'].includes(safePatch.assistantMode)
    ) {
      return res.status(400).json({ error: 'Invalid assistantMode' });
    }
    if (
      safePatch.defaultContinuationMode !== undefined &&
      !['continue', 'fresh'].includes(safePatch.defaultContinuationMode)
    ) {
      return res.status(400).json({ error: 'Invalid defaultContinuationMode' });
    }
    if (safePatch.autoFailover !== undefined && typeof safePatch.autoFailover !== 'boolean') {
      return res.status(400).json({ error: 'autoFailover must be a boolean' });
    }
    if (safePatch.officeTheme !== undefined && typeof safePatch.officeTheme !== 'string') {
      return res.status(400).json({ error: 'officeTheme must be a string' });
    }
    state.settings = { ...state.settings, ...safePatch };
    await saveStore(state);
    emitEvent('state:updated', { reason: 'settings' });
    res.json(sanitizeStateForClient(state));
  })
);

// Connectors CRUD & Quota Controls
app.patch(
  '/api/connectors/:id',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const connector = state.connectors.find((c) => c.id === req.params.id);
    if (!connector) return res.status(404).json({ error: 'Connector not found' });

    const { action, apiKey, clearApiKey } = req.body || {};
    const updates = pickFields(req.body, [
      'connected',
      'preferLive',
      'accountLabel',
      'model',
      'limit',
      'used',
      'tier',
    ]);

    if (action !== undefined && !['exhaust', 'resetQuota', 'boostUsage'].includes(action)) {
      return res.status(400).json({ error: 'Invalid connector action' });
    }

    if (action === 'exhaust') {
      connector.used = connector.limit;
    } else if (action === 'resetQuota') {
      connector.used = 0;
      connector.tokensUsed = 0;
    } else if (action === 'boostUsage') {
      connector.used = Math.min(connector.limit, connector.used + 20);
    }

    if (clearApiKey) {
      connector.apiKey = '';
      connector.preferLive = false;
    } else if (typeof apiKey === 'string' && apiKey.trim().length > 0) {
      if (apiKey.length > 512) {
        return res.status(400).json({ error: 'API key exceeds maximum length' });
      }
      connector.apiKey = apiKey.trim();
    }

    if (typeof updates.connected === 'boolean') connector.connected = updates.connected;
    if (typeof updates.preferLive === 'boolean') connector.preferLive = updates.preferLive;
    if (typeof updates.accountLabel === 'string') connector.accountLabel = updates.accountLabel.slice(0, 80);
    if (typeof updates.model === 'string') {
      if (!/^[a-zA-Z0-9._:/-]{1,80}$/.test(updates.model)) {
        return res.status(400).json({ error: 'Invalid model identifier format' });
      }
      connector.model = updates.model;
    }
    if (typeof updates.tier === 'string') connector.tier = updates.tier.slice(0, 80);
    if (typeof updates.limit === 'number' && Number.isFinite(updates.limit) && updates.limit > 0 && updates.limit <= 100000) {
      connector.limit = Math.round(updates.limit);
    }
    if (typeof updates.used === 'number' && Number.isFinite(updates.used) && updates.used >= 0) {
      connector.used = Math.min(connector.limit, Math.round(updates.used));
    }

    const wfNode = state.workflow.nodes.find((n) => n.connectorId === connector.id && n.type === 'connector');
    if (wfNode) {
      wfNode.enabled = connector.connected;
    }

    await saveStore(state);
    emitEvent('state:updated', { reason: 'connector', connectorId: connector.id });
    res.json(sanitizeStateForClient(state));
  })
);

// Office Agents CRUD
app.post(
  '/api/agents',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    if (state.agents.length >= 24) {
      return res.status(400).json({ error: 'Maximum of 24 office agents reached' });
    }
    const validConnectorIds = new Set(state.connectors.map((c) => c.id));
    const body = pickFields(req.body, [
      'name',
      'title',
      'department',
      'roleKey',
      'primaryConnector',
      'fallbackConnector',
      'color',
      'x',
      'y',
      'systemPrompt',
    ]);
    const primary = typeof body.primaryConnector === 'string' && validConnectorIds.has(body.primaryConnector)
      ? body.primaryConnector
      : 'chatgpt';
    const fallback = typeof body.fallbackConnector === 'string' && validConnectorIds.has(body.fallbackConnector)
      ? body.fallbackConnector
      : 'gemini';

    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 40) : 'Nova';
    const id = `agent-${Date.now()}`;
    const newAgent = {
      id,
      name,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 60) : 'Custom Specialist',
      department: typeof body.department === 'string' && body.department.trim() ? body.department.trim().slice(0, 40) : 'Operations',
      roleKey: typeof body.roleKey === 'string' ? body.roleKey.slice(0, 40) : 'research',
      primaryConnector: primary,
      fallbackConnector: fallback,
      color: typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : '#06b6d4',
      x: typeof body.x === 'number' && Number.isFinite(body.x) ? Math.max(10, Math.min(90, body.x)) : 22 + ((state.agents.length * 17) % 58),
      y: typeof body.y === 'number' && Number.isFinite(body.y) ? Math.max(12, Math.min(88, body.y)) : 35 + ((state.agents.length * 19) % 42),
      status: 'idle',
      currentTask: 'Ready for assignment',
      systemPrompt:
        typeof body.systemPrompt === 'string' && body.systemPrompt.trim()
          ? body.systemPrompt.trim().slice(0, 500)
          : 'Collaborate with the team and hand off structured outputs.',
      enabled: true,
    };
    state.agents.push(newAgent);
    await saveStore(state);
    emitEvent('state:updated', { reason: 'agent-added', agentId: newAgent.id });
    res.status(201).json(sanitizeStateForClient(state));
  })
);

app.patch(
  '/api/agents/:id',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const agent = state.agents.find((a) => a.id === req.params.id);
    if (!agent) return res.status(404).json({ error: 'Agent not found' });

    const validConnectorIds = new Set(state.connectors.map((c) => c.id));
    const safePatch = pickFields(req.body, [
      'name',
      'title',
      'department',
      'roleKey',
      'primaryConnector',
      'fallbackConnector',
      'color',
      'systemPrompt',
      'enabled',
    ]);
    if (typeof safePatch.name === 'string' && safePatch.name.trim()) agent.name = safePatch.name.trim().slice(0, 40);
    if (typeof safePatch.title === 'string') agent.title = safePatch.title.slice(0, 60);
    if (typeof safePatch.department === 'string') agent.department = safePatch.department.slice(0, 40);
    if (typeof safePatch.roleKey === 'string') agent.roleKey = safePatch.roleKey.slice(0, 40);
    if (typeof safePatch.primaryConnector === 'string') {
      if (!validConnectorIds.has(safePatch.primaryConnector)) {
        return res.status(400).json({ error: 'Unknown primaryConnector' });
      }
      agent.primaryConnector = safePatch.primaryConnector;
    }
    if (typeof safePatch.fallbackConnector === 'string') {
      if (!validConnectorIds.has(safePatch.fallbackConnector)) {
        return res.status(400).json({ error: 'Unknown fallbackConnector' });
      }
      agent.fallbackConnector = safePatch.fallbackConnector;
    }
    if (typeof safePatch.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(safePatch.color)) agent.color = safePatch.color;
    if (typeof safePatch.systemPrompt === 'string') agent.systemPrompt = safePatch.systemPrompt.slice(0, 500);
    if (typeof safePatch.enabled === 'boolean') agent.enabled = safePatch.enabled;

    await saveStore(state);
    emitEvent('state:updated', { reason: 'agent-updated', agentId: agent.id });
    res.json(sanitizeStateForClient(state));
  })
);

app.delete(
  '/api/agents/:id',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    if (req.params.id === 'orchestrator') {
      return res.status(400).json({ error: 'Cannot remove primary Nexus orchestrator' });
    }
    const before = state.agents.length;
    state.agents = state.agents.filter((a) => a.id !== req.params.id);
    if (state.agents.length === before) {
      return res.status(404).json({ error: 'Agent not found' });
    }
    await saveStore(state);
    emitEvent('state:updated', { reason: 'agent-removed', agentId: req.params.id });
    res.json(sanitizeStateForClient(state));
  })
);

// n8n-style Workflow Graph
app.put(
  '/api/workflow',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const { nodes, edges } = req.body || {};
    const validNodeTypes = new Set(['trigger', 'router', 'connector', 'output']);
    const validConnectorIds = new Set(state.connectors.map((c) => c.id));

    if (nodes !== undefined) {
      if (!Array.isArray(nodes) || nodes.length > 40) {
        return res.status(400).json({ error: 'Workflow nodes must be an array of at most 40 nodes' });
      }
      const validatedNodes = [];
      for (const raw of nodes) {
        if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) {
          return res.status(400).json({ error: 'Each workflow node requires a string id' });
        }
        if (!validNodeTypes.has(raw.type)) {
          return res.status(400).json({ error: `Invalid node type: ${raw.type}` });
        }
        if (typeof raw.x !== 'number' || !Number.isFinite(raw.x) || typeof raw.y !== 'number' || !Number.isFinite(raw.y)) {
          return res.status(400).json({ error: 'Each workflow node requires finite numeric x and y' });
        }
        if (raw.connectorId !== null && raw.connectorId !== undefined && !validConnectorIds.has(raw.connectorId)) {
          return res.status(400).json({ error: `Unknown connectorId on node ${raw.id}` });
        }
        validatedNodes.push({
          id: raw.id.slice(0, 64),
          type: raw.type,
          label: typeof raw.label === 'string' ? raw.label.slice(0, 60) : 'Node',
          subtitle: typeof raw.subtitle === 'string' ? raw.subtitle.slice(0, 100) : '',
          x: Math.max(0, Math.min(2000, Math.round(raw.x))),
          y: Math.max(0, Math.min(2000, Math.round(raw.y))),
          connectorId: raw.connectorId ?? null,
          enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
        });
      }
      state.workflow.nodes = validatedNodes;
    }

    if (edges !== undefined) {
      if (!Array.isArray(edges) || edges.length > 80) {
        return res.status(400).json({ error: 'Workflow edges must be an array of at most 80 edges' });
      }
      const nodeIds = new Set(state.workflow.nodes.map((n) => n.id));
      const validatedEdges = [];
      for (const raw of edges) {
        if (!raw || typeof raw.id !== 'string' || typeof raw.source !== 'string' || typeof raw.target !== 'string') {
          return res.status(400).json({ error: 'Each workflow edge requires id, source, and target' });
        }
        if (!nodeIds.has(raw.source) || !nodeIds.has(raw.target)) {
          return res.status(400).json({ error: 'Edge references unknown node id' });
        }
        validatedEdges.push({
          id: raw.id.slice(0, 64),
          source: raw.source,
          target: raw.target,
          label: typeof raw.label === 'string' ? raw.label.slice(0, 40) : 'Bridge',
          active: typeof raw.active === 'boolean' ? raw.active : true,
        });
      }
      state.workflow.edges = validatedEdges;
    }

    await saveStore(state);
    emitEvent('state:updated', { reason: 'workflow' });
    res.json(sanitizeStateForClient(state));
  })
);

// External Integrations: MCP Servers & Websites
app.post(
  '/api/integrations/mcp',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const body = pickFields(req.body, ['name', 'transport', 'endpoint', 'tools', 'boundAgent']);
    const transport = ['stdio', 'sse', 'http'].includes(body.transport) ? body.transport : 'sse';
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim().slice(0, 300) : '';
    if (!endpoint) return res.status(400).json({ error: 'Endpoint or command is required' });

    if (transport === 'http' || transport === 'sse') {
      try {
        await assertSafePublicHttpUrl(endpoint);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }
    } else if (UNSAFE_STDIO_RE.test(endpoint)) {
      return res.status(400).json({ error: 'Unsafe shell characters are not permitted in stdio command' });
    }

    const server = {
      id: `mcp-${Date.now()}`,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 60) : 'Custom MCP Server',
      transport,
      endpoint,
      status: 'connected',
      enabled: true,
      tools: Array.isArray(body.tools)
        ? body.tools.slice(0, 20).map((t) => String(t).trim().slice(0, 40)).filter(Boolean)
        : String(body.tools || 'query, execute')
            .split(',')
            .slice(0, 20)
            .map((t) => t.trim().slice(0, 40))
            .filter(Boolean),
      boundAgent: typeof body.boundAgent === 'string' ? body.boundAgent : 'antigravity',
    };
    state.integrations.mcpServers.push(server);
    await saveStore(state);
    emitEvent('state:updated', { reason: 'mcp-added' });
    res.status(201).json(sanitizeStateForClient(state));
  })
);

app.patch(
  '/api/integrations/mcp/:id',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const srv = state.integrations.mcpServers.find((m) => m.id === req.params.id);
    if (!srv) return res.status(404).json({ error: 'MCP server not found' });
    const safePatch = pickFields(req.body, ['name', 'enabled', 'boundAgent']);
    if (typeof safePatch.name === 'string') srv.name = safePatch.name.slice(0, 60);
    if (typeof safePatch.enabled === 'boolean') srv.enabled = safePatch.enabled;
    if (typeof safePatch.boundAgent === 'string') srv.boundAgent = safePatch.boundAgent;
    await saveStore(state);
    emitEvent('state:updated', { reason: 'mcp-updated' });
    res.json(sanitizeStateForClient(state));
  })
);

app.delete(
  '/api/integrations/mcp/:id',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const before = state.integrations.mcpServers.length;
    state.integrations.mcpServers = state.integrations.mcpServers.filter((m) => m.id !== req.params.id);
    if (state.integrations.mcpServers.length === before) {
      return res.status(404).json({ error: 'MCP server not found' });
    }
    await saveStore(state);
    emitEvent('state:updated', { reason: 'mcp-deleted' });
    res.json(sanitizeStateForClient(state));
  })
);

app.post(
  '/api/integrations/websites',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const body = pickFields(req.body, ['name', 'url', 'accountEmail', 'authType', 'boundConnector']);
    if (!body.url || typeof body.url !== 'string') {
      return res.status(400).json({ error: 'Website URL is required' });
    }
    let safeUrl;
    try {
      safeUrl = (await assertSafePublicHttpUrl(body.url.trim())).toString();
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }

    const validConnectorIds = new Set(state.connectors.map((c) => c.id));
    const bound = typeof body.boundConnector === 'string' && validConnectorIds.has(body.boundConnector)
      ? body.boundConnector
      : 'chatgpt';

    const site = {
      id: `web-${Date.now()}`,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 60) : 'Connected Web App',
      url: safeUrl,
      accountEmail: typeof body.accountEmail === 'string' ? body.accountEmail.slice(0, 80) : 'user@workspace.local',
      authType: typeof body.authType === 'string' ? body.authType.slice(0, 40) : 'API Key / Token',
      connected: true,
      boundConnector: bound,
      lastChecked: 'Added just now',
      latencyMs: null,
    };
    state.integrations.websites.push(site);
    await saveStore(state);
    emitEvent('state:updated', { reason: 'website-added' });
    res.status(201).json(sanitizeStateForClient(state));
  })
);

app.patch(
  '/api/integrations/websites/:id',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const site = state.integrations.websites.find((w) => w.id === req.params.id);
    if (!site) return res.status(404).json({ error: 'Website not found' });
    const safePatch = pickFields(req.body, ['name', 'connected', 'accountEmail', 'boundConnector']);
    if (typeof safePatch.name === 'string') site.name = safePatch.name.slice(0, 60);
    if (typeof safePatch.connected === 'boolean') site.connected = safePatch.connected;
    if (typeof safePatch.accountEmail === 'string') site.accountEmail = safePatch.accountEmail.slice(0, 80);
    if (typeof safePatch.boundConnector === 'string') site.boundConnector = safePatch.boundConnector;
    await saveStore(state);
    emitEvent('state:updated', { reason: 'website-updated' });
    res.json(sanitizeStateForClient(state));
  })
);

app.post(
  '/api/integrations/websites/:id/probe',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const site = state.integrations.websites.find((w) => w.id === req.params.id);
    if (!site) return res.status(404).json({ error: 'Website not found' });

    try {
      await assertSafePublicHttpUrl(site.url, { resolveDns: true });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }

    const start = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const resp = await fetch(site.url, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
      });
      clearTimeout(timer);
      site.latencyMs = Date.now() - start;
      site.connected = resp.status < 500;
      site.lastChecked = `HTTP ${resp.status} (${site.latencyMs}ms)`;
    } catch (err) {
      site.latencyMs = null;
      site.lastChecked = `Offline / Sandbox (${err.name || 'unreachable'})`;
    }
    await saveStore(state);
    res.json(sanitizeStateForClient(state));
  })
);

app.delete(
  '/api/integrations/websites/:id',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const before = state.integrations.websites.length;
    state.integrations.websites = state.integrations.websites.filter((w) => w.id !== req.params.id);
    if (state.integrations.websites.length === before) {
      return res.status(404).json({ error: 'Website not found' });
    }
    await saveStore(state);
    emitEvent('state:updated', { reason: 'website-deleted' });
    res.json(sanitizeStateForClient(state));
  })
);

// Personal AI Assistant Planner
app.post(
  '/api/assistant/plan',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const { prompt, target, continuationMode } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt is required' });
    }
    if (prompt.length > 10000) {
      return res.status(400).json({ error: 'Prompt exceeds 10,000 character limit' });
    }
    const mode = continuationMode === 'fresh' ? 'fresh' : state.settings.defaultContinuationMode;
    const plan = buildAssistantPlan(state, {
      prompt: prompt.trim(),
      target: typeof target === 'string' ? target.slice(0, 60) : '@team',
      continuationMode: mode,
    });
    res.json(plan);
  })
);

// Execute Orchestrated Run
app.post(
  '/api/runs/execute',
  asyncRoute(async (req, res) => {
    const state = await loadStore();
    const { prompt, target, steps, continuationMode, simulateFailoverOnStepIndex } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt is required' });
    }
    if (prompt.length > 10000) {
      return res.status(400).json({ error: 'Prompt exceeds 10,000 character limit' });
    }
    if (!Array.isArray(steps) || steps.length === 0 || steps.length > 12) {
      return res.status(400).json({ error: 'Steps must be a non-empty array of at most 12 steps' });
    }

    const validConnectorIds = new Set(state.connectors.map((c) => c.id));
    const sanitizedSteps = steps.map((s, idx) => ({
      id: typeof s?.id === 'string' ? s.id.slice(0, 64) : `step-${idx + 1}`,
      agentId: typeof s?.agentId === 'string' ? s.agentId.slice(0, 64) : 'orchestrator',
      agentName: typeof s?.agentName === 'string' ? s.agentName.slice(0, 80) : 'Nexus',
      role: typeof s?.role === 'string' ? s.role.slice(0, 40) : 'automation',
      selectedConnector:
        typeof s?.selectedConnector === 'string' && validConnectorIds.has(s.selectedConnector)
          ? s.selectedConnector
          : 'chatgpt',
      subPrompt: typeof s?.subPrompt === 'string' ? s.subPrompt.slice(0, 10000) : prompt.trim(),
    }));

    const simIdx =
      typeof simulateFailoverOnStepIndex === 'number' &&
      Number.isInteger(simulateFailoverOnStepIndex) &&
      simulateFailoverOnStepIndex >= 0 &&
      simulateFailoverOnStepIndex < sanitizedSteps.length
        ? simulateFailoverOnStepIndex
        : null;

    const run = await executeOrchestratedRun({
      state,
      saveState: saveStore,
      emitEvent,
      prompt: prompt.trim(),
      target: typeof target === 'string' ? target.slice(0, 60) : '@team',
      steps: sanitizedSteps,
      continuationMode: continuationMode === 'fresh' ? 'fresh' : state.settings.defaultContinuationMode,
      simulateFailoverOnStepIndex: simIdx,
    });
    res.json({ run, state: sanitizeStateForClient(state) });
  })
);

// Clean JSON 404 for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Serve built frontend in local production if dist/ exists
const distDir = path.join(__dirname, '..', 'dist');
if (!process.env.VERCEL && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global error handler (returns sanitized JSON without stack traces)
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON request body' });
  }
  const status = typeof err?.status === 'number' ? err.status : 500;
  const message = status < 500 ? err.message : 'Internal server error';
  res.status(status).json({ error: message });
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`NexusBridge AI server listening on http://localhost:${PORT}`);
  });
}

export default app;
