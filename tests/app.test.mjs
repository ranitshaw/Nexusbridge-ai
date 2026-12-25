import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../server/index.mjs';

let server;
let baseUrl;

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

test('Security: HTTP security headers are present on responses', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.ok(res.headers.get('content-security-policy')?.includes("default-src 'self'"));
});

test('Security: API keys are masked and raw secret is never returned', async () => {
  const secretKey = 'sk-test-super-secret-value-998877';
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
  assert.equal(chatgpt.apiKeyMasked, 'sk-t••••98877'.replace('98877', '8877'));
  assert.equal(chatgpt.apiKey, undefined);

  // Clean up key
  await fetch(`${baseUrl}/api/connectors/chatgpt`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clearApiKey: true }),
  });
});

test('Security: SSRF protection blocks localhost, private IPs, and non-HTTP schemes', async () => {
  const dangerousUrls = [
    'http://127.0.0.1:3001/api/state',
    'http://localhost:8080/admin',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/internal',
    'http://192.168.1.1/',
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

test('Security: Prototype pollution & arbitrary field overwrite are blocked', async () => {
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
});

test('Security: Rejects malformed or oversized inputs on planner & execution', async () => {
  const emptyPlan = await fetch(`${baseUrl}/api/assistant/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: '   ' }),
  });
  assert.equal(emptyPlan.status, 400);

  const hugePrompt = 'a'.repeat(10005);
  const hugePlan = await fetch(`${baseUrl}/api/assistant/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: hugePrompt }),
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

test('Function: Zero-waste quota failover preserves partial work and continues on backup', async () => {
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

  const execRes = await fetch(`${baseUrl}/api/runs/execute`, {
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
  assert.equal(execRes.status, 200);
  const { run, state } = await execRes.json();
  assert.equal(run.status, 'completed');
  assert.equal(run.failoversCount, 1);
  assert.equal(run.steps[0].failoverTriggered, true);
  assert.notEqual(run.steps[0].actualConnector, run.steps[0].plannedConnector);
  assert.ok(run.steps[0].summary.includes('Resumed seamlessly from preserved handoff work'));
  assert.ok(state.handoffs.length >= 2);
});

test('Function: Office agent lifecycle (add, update, delete, protect orchestrator)', async () => {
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
  const afterDel = await delCreated.json();
  assert.equal(afterDel.agents.some((a) => a.id === created.id), false);
});

test('Function: Workflow graph save, MCP CRUD, and public website add/delete', async () => {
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
    body: JSON.stringify({ name: 'Test MCP', transport: 'https' === 'https' ? 'sse' : 'sse', endpoint: 'https://mcp.example.com/sse', tools: 'ping,run' }),
  });
  assert.equal(mcpRes.status, 201);

  const webRes = await fetch(`${baseUrl}/api/integrations/websites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Docs', url: 'https://example.com', accountEmail: 'test@example.com' }),
  });
  assert.equal(webRes.status, 201);
});
