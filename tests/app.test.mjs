import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { app } from '../server/index.mjs';

let server;
let baseUrl;
const STORE_PATH = path.resolve('server/data/store.json');

test.before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
  await fetch(`${baseUrl}/api/state/reset`, { method: 'POST' });
});

test.after(async () => {
  await fetch(`${baseUrl}/api/state/reset`, { method: 'POST' });
  await new Promise((resolve) => server.close(resolve));
});

test('Security: HTTP security, CSP, COOP/CORP, rate-limit, and no-store headers', async () => {
  const res = await fetch(`${baseUrl}/api/state`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.ok(res.headers.get('cache-control')?.includes('no-store'));
  assert.ok(res.headers.get('x-ratelimit-limit'));
  assert.ok(res.headers.get('content-security-policy')?.includes("object-src 'none'"));
});

test('Security: Untrusted CORS origins (including arbitrary *.vercel.app) are rejected', async () => {
  const res = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://evil-phish.vercel.app' },
  });
  assert.equal(res.status, 403);
  const body = await res.json();
  assert.ok(body.error.includes('CORS'));
});

test('Security: API keys are encrypted with AES-256-GCM on disk and masked in responses', async () => {
  const secretKey = 'demo-key-super-secret-value-998877';
  const patchRes = await fetch(`${baseUrl}/api/connectors/chatgpt`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey: secretKey, preferLive: true }),
  });
  assert.equal(patchRes.status, 200);
  const rawBody = await patchRes.text();
  assert.equal(rawBody.includes(secretKey), false, 'Raw API key must never be echoed back');

  const parsed = JSON.parse(rawBody);
  const chatgpt = parsed.connectors.find((c) => c.id === 'chatgpt');
  assert.equal(chatgpt.hasApiKey, true);
  assert.equal(chatgpt.apiKeyMasked, 'demo••••8877');
  assert.equal(chatgpt.apiKey, undefined);

  // Verify on-disk persistence is AES-256-GCM encrypted
  const diskRaw = await fs.readFile(STORE_PATH, 'utf8');
  assert.equal(diskRaw.includes(secretKey), false, 'Plaintext API key must never be written to disk');
  const diskJson = JSON.parse(diskRaw);
  const diskChatgpt = diskJson.connectors.find((c) => c.id === 'chatgpt');
  assert.ok(diskChatgpt.apiKey.startsWith('enc:v1:'), 'Expected enc:v1 AES-256-GCM envelope on disk');

  await fetch(`${baseUrl}/api/connectors/chatgpt`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clearApiKey: true }),
  });
});

test('Security: SSRF protection blocks localhost, private, CGNAT, metadata IPs, and non-HTTP schemes', async () => {
  const dangerousUrls = [
    'http://127.0.0.1:3001/api/state',
    'http://localhost:8080/admin',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/internal',
    'http://100.64.0.1/cgnat',
    'http://192.168.1.1/',
    'http://user:pass@example.com/',
    'file:///etc/passwd',
    'javascript:alert(1)',
  ];

  for (const url of dangerousUrls) {
    const res = await fetch(`${baseUrl}/api/integrations/websites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Evil', url }),
    });
    assert.equal(res.status, 400, `Expected SSRF URL to be rejected: ${url}`);
  }
});

test('Security: Shell metacharacters in stdio MCP command and unsafe model IDs are rejected', async () => {
  const mcpRes = await fetch(`${baseUrl}/api/integrations/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Unsafe MCP',
      transport: 'stdio',
      endpoint: 'npx @mcp/server; whoami',
    }),
  });
  assert.equal(mcpRes.status, 400);

  const modelRes = await fetch(`${baseUrl}/api/connectors/gemini`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gemini-2.5-flash?evil=1' }),
  });
  assert.equal(modelRes.status, 400);
});

test('Security: Prototype pollution, arbitrary field overwrite, malformed JSON & 404 handling', async () => {
  const res = await fetch(`${baseUrl}/api/agents/pm`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'hacked-id',
      __proto__: { polluted: true },
      title: 'Senior Product Manager',
    }),
  });
  assert.equal(res.status, 200);
  const state = await res.json();
  const pm = state.agents.find((a) => a.id === 'pm');
  assert.ok(pm, 'Agent id must remain immutable');
  assert.equal(pm.title, 'Senior Product Manager');
  assert.equal(({}).polluted, undefined);

  const badJsonRes = await fetch(`${baseUrl}/api/settings`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad-json',
  });
  assert.equal(badJsonRes.status, 400);
  const badJson = await badJsonRes.json();
  assert.equal(badJson.error, 'Malformed JSON request body');

  const notFoundRes = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(notFoundRes.status, 404);
  const nf = await notFoundRes.json();
  assert.equal(nf.error, 'API endpoint not found');
});

test('Security: Rejects invalid workflow schemas, malformed prompts, and invalid step arrays', async () => {
  const badWf = await fetch(`${baseUrl}/api/workflow`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nodes: [{ id: 'n1', type: 'evil-type', x: 10, y: 10 }],
      edges: [],
    }),
  });
  assert.equal(badWf.status, 400);

  const danglingEdge = await fetch(`${baseUrl}/api/workflow`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nodes: [{ id: 'n1', type: 'trigger', label: 'Start', x: 10, y: 10 }],
      edges: [{ id: 'e1', source: 'n1', target: 'nonexistent', label: 'X', active: true }],
    }),
  });
  assert.equal(danglingEdge.status, 400);

  const hugePlan = await fetch(`${baseUrl}/api/assistant/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'a'.repeat(10005) }),
  });
  assert.equal(hugePlan.status, 400);

  const badExec = await fetch(`${baseUrl}/api/runs/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'Valid', steps: [] }),
  });
  assert.equal(badExec.status, 400);
});

test('Function: Cross-app planner routes photo to Gemini and research to ChatGPT', async () => {
  const res = await fetch(`${baseUrl}/api/assistant/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'In Claude draft the concept, give photo generation to Gemini, and research to ChatGPT',
      target: '@team',
      continuationMode: 'continue',
    }),
  });
  assert.equal(res.status, 200);
  const plan = await res.json();
  assert.equal(plan.crossAppDetected, true);
  assert.ok(plan.steps.some((s) => s.role === 'image-gen' && s.selectedConnector === 'gemini'));
  assert.ok(plan.steps.some((s) => s.role === 'research' && s.selectedConnector === 'chatgpt'));
});

test('Function: Zero-waste quota failover supports both Continue and Start Fresh modes', async () => {
  const planRes = await fetch(`${baseUrl}/api/assistant/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'Build the billing API and run security check',
      target: '@team',
      continuationMode: 'continue',
    }),
  });
  const plan = await planRes.json();

  const execContinue = await fetch(`${baseUrl}/api/runs/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'Build the billing API and run security check',
      target: '@team',
      steps: plan.steps,
      continuationMode: 'continue',
      simulateFailoverOnStepIndex: 0,
    }),
  });
  assert.equal(execContinue.status, 200);
  const contData = await execContinue.json();
  assert.equal(contData.run.failoversCount, 1);
  assert.ok(contData.run.steps[0].summary.includes('Resumed seamlessly from preserved handoff work'));

  const execFresh = await fetch(`${baseUrl}/api/runs/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'Build the billing API and run security check',
      target: '@team',
      steps: plan.steps,
      continuationMode: 'fresh',
      simulateFailoverOnStepIndex: 0,
    }),
  });
  assert.equal(execFresh.status, 200);
  const freshData = await execFresh.json();
  assert.ok(freshData.run.steps[0].summary.includes('Started fresh per user preference'));
});

test('Function: Office agent lifecycle, workflow save, MCP CRUD, and website CRUD', async () => {
  const addRes = await fetch(`${baseUrl}/api/agents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Cipher',
      title: 'Privacy Engineer',
      department: 'Security',
      roleKey: 'security',
      primaryConnector: 'claude',
      fallbackConnector: 'antigravity',
    }),
  });
  assert.equal(addRes.status, 201);
  const afterAdd = await addRes.json();
  const created = afterAdd.agents.find((a) => a.name === 'Cipher');
  assert.ok(created);

  const delOrch = await fetch(`${baseUrl}/api/agents/orchestrator`, { method: 'DELETE' });
  assert.equal(delOrch.status, 400);

  const delCreated = await fetch(`${baseUrl}/api/agents/${created.id}`, { method: 'DELETE' });
  assert.equal(delCreated.status, 200);

  const wfRes = await fetch(`${baseUrl}/api/workflow`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nodes: [{ id: 'n1', type: 'trigger', label: 'Start', subtitle: 'Cmd', x: 50, y: 50, connectorId: null, enabled: true }],
      edges: [],
    }),
  });
  assert.equal(wfRes.status, 200);

  const mcpRes = await fetch(`${baseUrl}/api/integrations/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test MCP', transport: 'sse', endpoint: 'https://mcp.example.com/sse', tools: 'ping,run' }),
  });
  assert.equal(mcpRes.status, 201);

  const webRes = await fetch(`${baseUrl}/api/integrations/websites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Docs', url: 'https://example.com', accountEmail: 'test@example.com' }),
  });
  assert.equal(webRes.status, 201);
});
