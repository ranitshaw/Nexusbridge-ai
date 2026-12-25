/**
 * Executes a task step against either a live AI provider API (when apiKey + preferLive are enabled)
 * or the local NexusBridge Intelligence Simulator.
 *
 * Security & Reliability:
 * - Strict 25s AbortController timeout on all upstream provider requests.
 * - Sends Gemini API key via `x-goog-api-key` header instead of URL query string.
 * - Validates model identifiers against strict safe character patterns.
 * - Throws QuotaExhaustedError on HTTP 429/402/529 so the orchestrator fails over cleanly.
 */

export class QuotaExhaustedError extends Error {
  constructor(message, partialWork = '') {
    super(message);
    this.name = 'QuotaExhaustedError';
    this.partialWork = partialWork;
  }
}

const SAFE_MODEL_RE = /^[a-zA-Z0-9._:/-]{1,80}$/;

function assertSafeModel(model, fallback) {
  if (typeof model === 'string' && SAFE_MODEL_RE.test(model)) return model;
  return fallback;
}

async function fetchWithTimeout(url, options, timeoutMs = 25_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function executeConnectorStep({
  connector,
  role,
  agentName,
  prompt,
  previousContext,
  handoffWork,
  continuationMode,
  attachedTools,
}) {
  const systemContext = [
    `You are ${agentName}, acting in the role of "${role}" via the ${connector.name} (${connector.model}) connector inside NexusBridge AI.`,
    attachedTools?.length ? `Available connected MCP/Website tools: ${attachedTools.join(', ')}.` : '',
    previousContext ? `Previous pipeline outputs to build upon:\n${previousContext}` : '',
    handoffWork && continuationMode === 'continue'
      ? `CRITICAL HANDOFF CONTEXT (previous connector ran out of quota; DO NOT waste their work — continue seamlessly from here):\n${handoffWork}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  if (connector.preferLive && connector.apiKey && connector.apiKey.trim()) {
    return executeLiveProvider({ connector, role, prompt, systemContext });
  }

  await new Promise((r) => setTimeout(r, 320 + Math.floor(Math.random() * 200)));
  return generateBridgeOutput({
    connector,
    role,
    agentName,
    prompt,
    previousContext,
    handoffWork,
    continuationMode,
    attachedTools,
  });
}

async function executeLiveProvider({ connector, role, prompt, systemContext }) {
  const key = connector.apiKey.trim();

  if (connector.id === 'chatgpt') {
    const model = assertSafeModel(connector.model, 'gpt-4o');
    const res = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemContext },
          { role: 'user', content: prompt },
        ],
        max_tokens: 700,
      }),
    });
    if (res.status === 429 || res.status === 402) {
      throw new QuotaExhaustedError(`OpenAI quota/rate limit reached (${res.status}).`);
    }
    if (!res.ok) {
      throw new Error(`OpenAI API request failed with status ${res.status}.`);
    }
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || 'No content returned.';
    const tokens = data.usage?.total_tokens || 1200;
    return { mode: 'live', output: content, tokensUsed: tokens };
  }

  if (connector.id === 'claude') {
    const model = assertSafeModel(connector.model, 'claude-sonnet-4-20250514');
    const res = await fetchWithTimeout('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 700,
        system: systemContext,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (res.status === 429 || res.status === 529) {
      throw new QuotaExhaustedError(`Anthropic quota/rate limit reached (${res.status}).`);
    }
    if (!res.ok) {
      throw new Error(`Anthropic API request failed with status ${res.status}.`);
    }
    const data = await res.json();
    const content = data.content?.map((c) => c.text).join('\n') || 'No content returned.';
    const tokens = (data.usage?.input_tokens || 400) + (data.usage?.output_tokens || 500);
    return { mode: 'live', output: content, tokensUsed: tokens };
  }

  if (connector.id === 'gemini') {
    const model = assertSafeModel(connector.model, 'gemini-2.5-flash');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${systemContext}\n\nUser Task:\n${prompt}` }] }],
      }),
    });
    if (res.status === 429) {
      throw new QuotaExhaustedError(`Gemini API quota/rate limit reached (${res.status}).`);
    }
    if (!res.ok) {
      throw new Error(`Gemini API request failed with status ${res.status}.`);
    }
    const data = await res.json();
    const content = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n') || 'No content returned.';
    const tokens = data.usageMetadata?.totalTokenCount || 1100;
    return { mode: 'live', output: content, tokensUsed: tokens };
  }

  return generateBridgeOutput({
    connector,
    role,
    agentName: connector.name,
    prompt,
    previousContext,
    handoffWork,
    continuationMode,
  });
}

function generateBridgeOutput({
  connector,
  role,
  agentName,
  prompt,
  previousContext,
  handoffWork,
  continuationMode,
  attachedTools = [],
}) {
  const snippet = prompt.length > 90 ? `${prompt.slice(0, 90)}...` : prompt;
  const handoffNote =
    handoffWork && continuationMode === 'continue'
      ? `Resumed seamlessly from preserved handoff work:\n> "${handoffWork.slice(0, 140)}..."\n\n`
      : handoffWork && continuationMode === 'fresh'
      ? `Started fresh per user preference (ignored prior partial draft).\n\n`
      : '';

  const toolLine = attachedTools.length
    ? `\n• Bound Tools Invoked: ${attachedTools.join(', ')}`
    : '';

  const templates = {
    'image-gen':
      `${handoffNote}[${connector.name} • Visual & Imagen Studio — ${agentName}]\n` +
      `• Cross-App Visual Render Plan for: "${snippet}"\n` +
      `• Prompt Spec: Ultra-clean editorial composition, volumetric studio rim lighting, 8K aspect 16:9, brand-consistent palette.\n` +
      `• Generated Asset Variants: hero-concept-v1.png, social-banner-4k.png, thumbnail-focus.png\n` +
      `• Ready to pass visual metadata & palette tokens to downstream agents.${toolLine}`,
    research:
      `${handoffNote}[${connector.name} • Deep Research Desk — ${agentName}]\n` +
      `• Synthesized 6 primary angles for: "${snippet}"\n` +
      `• Key Findings: Market demand favors modular multi-model pipelines with zero-downtime quota failover.\n` +
      `• Competitor Gap: Single-model tools fail when specialized tasks (photo vs. code vs. research) collide.\n` +
      `• Deliverable: Structured research brief handed to Product & Engineering.${toolLine}`,
    coding:
      `${handoffNote}[${connector.name} • Engineering & Code Bridge — ${agentName}]\n` +
      `• Architected implementation for: "${snippet}"\n` +
      `• Modules Drafted: connectorRouter.ts, handoffContextStore.ts, quotaGuardMiddleware.ts\n` +
      `• Verified type contracts, error boundaries, and state continuity.${previousContext ? ' Integrated upstream research & visual tokens.' : ''}${toolLine}`,
    security:
      `${handoffNote}[${connector.name} • Security & Compliance Audit — ${agentName}]\n` +
      `• Audited pipeline artifacts for: "${snippet}"\n` +
      `• Checks Passed: AES-256-GCM key encryption at rest, strict CORS origin hygiene, SSRF & MCP boundary checks.\n` +
      `• Risk Rating: Low (0 critical findings). Approved for deployment.${toolLine}`,
    marketing:
      `${handoffNote}[${connector.name} • Growth & Positioning — ${agentName}]\n` +
      `• Launch Messaging for: "${snippet}"\n` +
      `• Headline: "Never Lose Context When an AI Hits Its Limit."\n` +
      `• Channels: Product Hunt launch kit, interactive demo flow, onboarding email sequence.${toolLine}`,
    'product-management':
      `${handoffNote}[${connector.name} • Product Spec — ${agentName}]\n` +
      `• Decomposed goal "${snippet}" into clear user stories & acceptance criteria.\n` +
      `• Assigned optimal specialists across Design, Research, Engineering & Security.${toolLine}`,
    automation:
      `${handoffNote}[${connector.name} • Orchestration & MCP Execution — ${agentName}]\n` +
      `• Coordinated multi-connector pipeline for: "${snippet}"\n` +
      `• Verified n8n workflow edge routing, MCP tool readiness, and quota buffers across all connected apps.${toolLine}`,
  };

  return {
    mode: 'bridge',
    output: templates[role] || templates.automation,
    tokensUsed: 1800 + Math.floor(Math.random() * 2400),
  };
}
