import { executeConnectorStep, QuotaExhaustedError } from './providers.mjs';

const ROLE_KEYWORDS = [
  { role: 'image-gen', label: 'Photo & Visual Generation', keywords: ['photo', 'image', 'picture', 'illustration', 'logo', 'banner', 'design', 'ui', 'mockup', 'visual', 'draw'] },
  { role: 'research', label: 'Deep Research & Analysis', keywords: ['research', 'market', 'competitor', 'analyze', 'study', 'find', 'compare', 'trend', 'summary', 'data'] },
  { role: 'coding', label: 'Architecture & Coding', keywords: ['code', 'build', 'api', 'app', 'website', 'script', 'function', 'bug', 'fix', 'backend', 'frontend', 'react', 'database'] },
  { role: 'marketing', label: 'Marketing & Copywriting', keywords: ['marketing', 'copy', 'campaign', 'launch', 'seo', 'ad', 'post', 'pitch', 'email', 'landing'] },
  { role: 'security', label: 'Security & QA Audit', keywords: ['security', 'audit', 'vuln', 'auth', 'key', 'privacy', 'test', 'qa', 'compliance', 'safe'] },
  { role: 'product-management', label: 'Product Strategy & PRD', keywords: ['plan', 'prd', 'roadmap', 'product', 'spec', 'feature', 'strategy', 'manage', 'draft', 'concept'] },
];

/**
 * Picks the best available connector for a given role, optionally excluding one connector.
 */
export function pickBestConnector(connectors, role, excludeIds = []) {
  const candidates = connectors
    .filter((c) => c.connected && !excludeIds.includes(c.id))
    .map((c) => {
      const remaining = Math.max(0, c.limit - c.used);
      const hasQuota = remaining >= (c.costPerStep || 5);
      const baseScore = c.roleScore?.[role] ?? 75;
      return {
        connector: c,
        hasQuota,
        remaining,
        score: baseScore + (hasQuota ? 100 : -200) + Math.min(20, remaining / 5),
      };
    })
    .sort((a, b) => b.score - a.score);

  return candidates[0]?.connector || null;
}

/**
 * Personal AI Assistant ("Nexus"): Analyzes the prompt, detects cross-app delegation
 * (e.g., "from Claude give photo command to Gemini and research to ChatGPT"),
 * suggests optimal connector-to-role assignments, and lets the user accept or customize.
 */
export function buildAssistantPlan(state, { prompt, target = '@team', continuationMode = 'continue' }) {
  const lower = prompt.toLowerCase();
  const enabledAgents = state.agents.filter((a) => a.enabled);
  const connectors = state.connectors;

  // Detect explicit connector mentions in prompt
  const mentionedConnectors = connectors
    .filter((c) => lower.includes(c.id) || lower.includes(c.name.toLowerCase()))
    .map((c) => c.id);

  // Detect targeted single agent or connector
  const cleanTarget = target.replace(/^@/, '').toLowerCase();
  const targetedAgent = enabledAgents.find(
    (a) => a.id.toLowerCase() === cleanTarget || a.name.toLowerCase() === cleanTarget
  );
  const targetedConnector = connectors.find((c) => c.id === cleanTarget);

  const detectedRoles = [];
  for (const rk of ROLE_KEYWORDS) {
    if (rk.keywords.some((kw) => lower.includes(kw))) {
      detectedRoles.push(rk.role);
    }
  }

  // If user targeted a specific agent/connector and didn't mention cross-app delegation
  if (targetedAgent && cleanTarget !== 'team' && mentionedConnectors.length <= 1) {
    const recommended = pickBestConnector(connectors, targetedAgent.roleKey);
    const assignedConnector =
      connectors.find((c) => c.id === targetedAgent.primaryConnector && c.connected && c.used < c.limit) ||
      recommended ||
      connectors[0];

    return {
      assistantSummary: `Targeted ${targetedAgent.name} (${targetedAgent.title}). Recommended ${recommended?.name || assignedConnector.name} based on ${targetedAgent.roleKey} strength and remaining quota.`,
      crossAppDetected: false,
      continuationMode,
      suggestions:
        recommended && recommended.id !== targetedAgent.primaryConnector
          ? [
              `Switch ${targetedAgent.name} from ${targetedAgent.primaryConnector} to ${recommended.name} for higher ${targetedAgent.roleKey} score or available quota.`,
            ]
          : [`${assignedConnector.name} is optimal and has ${assignedConnector.limit - assignedConnector.used} credits left.`],
      steps: [
        {
          id: 'step-1',
          agentId: targetedAgent.id,
          agentName: `${targetedAgent.name} (${targetedAgent.title})`,
          role: targetedAgent.roleKey,
          suggestedConnector: recommended?.id || assignedConnector.id,
          selectedConnector: assignedConnector.id,
          reason: `Direct command to @${targetedAgent.name} using ${assignedConnector.name}.`,
          subPrompt: prompt,
        },
      ],
    };
  }

  if (targetedConnector && mentionedConnectors.length <= 1 && detectedRoles.length <= 1) {
    const role = detectedRoles[0] || targetedConnector.strengths[0] || 'automation';
    const best = pickBestConnector(connectors, role);
    const matchingAgent = enabledAgents.find((a) => a.roleKey === role) || enabledAgents[0];
    const suggestions = [];
    if (best && best.id !== targetedConnector.id) {
      suggestions.push(
        `You targeted @${targetedConnector.name} for "${role}", but ${best.name} scores higher here (${best.roleScore?.[role] || 95}/100) and has ${best.limit - best.used} credits remaining.`
      );
    }
    return {
      assistantSummary: `Direct command to ${targetedConnector.name}${best && best.id !== targetedConnector.id ? ` — Nexus recommends ${best.name} for best ${role} quality.` : '.'}`,
      crossAppDetected: false,
      continuationMode,
      suggestions,
      steps: [
        {
          id: 'step-1',
          agentId: matchingAgent.id,
          agentName: `${matchingAgent.name} (${matchingAgent.title})`,
          role,
          suggestedConnector: best?.id || targetedConnector.id,
          selectedConnector: targetedConnector.connected ? targetedConnector.id : best?.id || targetedConnector.id,
          reason: `Assigned to ${targetedConnector.name} (recommended: ${best?.name || targetedConnector.name}).`,
          subPrompt: prompt,
        },
      ],
    };
  }

  // Multi-role / Cross-app orchestration!
  const rolesToRun = detectedRoles.length > 0 ? detectedRoles.slice(0, 4) : ['product-management', 'research', 'coding'];
  // Ensure logical team order
  const order = ['product-management', 'image-gen', 'research', 'coding', 'marketing', 'security'];
  rolesToRun.sort((a, b) => order.indexOf(a) - order.indexOf(b));

  const suggestions = [];
  const steps = rolesToRun.map((role, idx) => {
    const agent =
      enabledAgents.find((a) => a.roleKey === role) ||
      enabledAgents[idx % enabledAgents.length];
    const best = pickBestConnector(connectors, role);
    const primary = connectors.find((c) => c.id === agent.primaryConnector);

    // Check explicit cross-app hints like "photo ... gemini" or "research ... chatgpt"
    let chosen = best || primary || connectors[0];
    if (role === 'image-gen' && lower.includes('gemini')) {
      chosen = connectors.find((c) => c.id === 'gemini') || chosen;
    } else if (role === 'research' && lower.includes('chatgpt')) {
      chosen = connectors.find((c) => c.id === 'chatgpt') || chosen;
    } else if (role === 'coding' && lower.includes('claude')) {
      chosen = connectors.find((c) => c.id === 'claude') || chosen;
    }

    // Notice if a connector was mentioned for a weak role (e.g., Claude for photo)
    if (role === 'image-gen' && lower.includes('claude') && chosen.id === 'gemini') {
      suggestions.push(
        `Cross-App Delegation: Claude orchestrates the creative brief & hands off the photo generation command directly to Gemini (Imagen), which scores 99/100 on visuals.`
      );
    }

    if (primary && !primary.connected) {
      suggestions.push(`${primary.name} is disconnected — auto-routed ${agent.name}'s "${role}" role to ${chosen.name}.`);
    } else if (primary && primary.used >= primary.limit) {
      suggestions.push(`${primary.name} is at 100% usage limit — pre-routed to ${chosen.name} so work never stalls.`);
    } else if (best && primary && best.id !== primary.id) {
      suggestions.push(`For "${role}", Nexus recommends ${best.name} (${best.roleScore?.[role]}/100) over ${primary.name}.`);
    }

    return {
      id: `step-${idx + 1}`,
      agentId: agent.id,
      agentName: `${agent.name} (${agent.title})`,
      role,
      suggestedConnector: best?.id || chosen.id,
      selectedConnector: chosen.id,
      reason: `${chosen.name} selected for ${role} (${chosen.roleScore?.[role] || 85}/100 fit, ${Math.max(0, chosen.limit - chosen.used)} credits left).`,
      subPrompt: `[Role: ${role}] ${prompt}`,
    };
  });

  if (suggestions.length === 0) {
    suggestions.push('All assigned connectors are online with healthy quota buffers. Ready for multi-agent execution.');
  }

  return {
    assistantSummary: `Nexus decomposed this into ${steps.length} collaborative team step${steps.length > 1 ? 's' : ''} across your connected AI apps.`,
    crossAppDetected: steps.length > 1 || mentionedConnectors.length > 1,
    continuationMode,
    suggestions,
    steps,
  };
}

/**
 * Executes a planned run step-by-step, handling real-time SSE broadcasts,
 * usage deductions, automatic quota failover, and zero-waste context handoffs.
 */
export async function executeOrchestratedRun({
  state,
  saveState,
  emitEvent,
  prompt,
  target,
  steps,
  continuationMode = 'continue',
  simulateFailoverOnStepIndex = null,
}) {
  const runId = `run-${Date.now()}`;
  const runRecord = {
    id: runId,
    timestamp: new Date().toISOString(),
    prompt,
    target,
    continuationMode,
    status: 'running',
    failoversCount: 0,
    steps: [],
  };

  state.runs.unshift(runRecord);
  if (state.runs.length > 30) state.runs.length = 30;
  await saveState(state);

  emitEvent('run:started', { runId, prompt, target, stepCount: steps.length });

  const attachedTools = [
    ...state.integrations.mcpServers.filter((m) => m.enabled).map((m) => `MCP:${m.name}`),
    ...state.integrations.websites.filter((w) => w.connected).map((w) => `Web:${w.name}`),
  ];

  let accumulatedContext = '';

  for (let i = 0; i < steps.length; i++) {
    const planStep = steps[i];
    const agent = state.agents.find((a) => a.id === planStep.agentId);
    let activeConnector = state.connectors.find((c) => c.id === planStep.selectedConnector) || state.connectors[0];

    // Update office agent status -> working
    if (agent) {
      agent.status = 'working';
      agent.currentTask = `Running ${planStep.role} via ${activeConnector.name}`;
      await saveState(state);
      emitEvent('agent:status', { agentId: agent.id, status: 'working', connectorId: activeConnector.id, task: agent.currentTask });
    }

    emitEvent('step:started', {
      runId,
      stepIndex: i,
      agentId: planStep.agentId,
      connectorId: activeConnector.id,
      role: planStep.role,
    });

    let failoverTriggered = false;
    let handoffId = null;
    let partialDraft = '';
    const originalConnectorId = activeConnector.id;

    // Check if connector is disconnected, out of quota, or user forced a failover demo on this step
    const forceExhaustion = simulateFailoverOnStepIndex === i;
    const isOutOfQuota = !activeConnector.connected || activeConnector.used >= activeConnector.limit || forceExhaustion;

    if (isOutOfQuota) {
      if (forceExhaustion) {
        activeConnector.used = activeConnector.limit;
      }

      // Generate partial work that MUST NOT go to waste!
      partialDraft =
        `Partial work captured from ${activeConnector.name} (${planStep.role}) before limit reached: ` +
        `Analyzed prompt "${prompt.slice(0, 70)}", drafted initial structure & key decisions (55% complete).`;

      const fallback = pickBestConnector(state.connectors, planStep.role, [activeConnector.id]);
      if (!fallback) {
        const failedStep = {
          id: planStep.id,
          agentId: planStep.agentId,
          agentName: planStep.agentName,
          role: planStep.role,
          plannedConnector: originalConnectorId,
          actualConnector: originalConnectorId,
          failoverTriggered: false,
          tokensUsed: 0,
          status: 'failed',
          summary: `All connected apps exhausted or offline for ${planStep.role}.`,
        };
        runRecord.steps.push(failedStep);
        if (agent) agent.status = 'blocked';
        emitEvent('step:failed', { runId, step: failedStep });
        continue;
      }

      failoverTriggered = true;
      runRecord.failoversCount += 1;
      handoffId = `ho-${Date.now()}-${i}`;

      const handoffRecord = {
        id: handoffId,
        timestamp: new Date().toISOString(),
        runId,
        fromConnector: originalConnectorId,
        toConnector: fallback.id,
        role: planStep.role,
        reason: !activeConnector.connected
          ? `${activeConnector.name} disconnected — rerouted automatically`
          : `${activeConnector.name} reached 100% usage limit (${activeConnector.used}/${activeConnector.limit})`,
        mode: continuationMode,
        preservedWork: partialDraft,
        outcome:
          continuationMode === 'continue'
            ? `${fallback.name} absorbed prior context and continued seamlessly.`
            : `${fallback.name} restarted step fresh per user preference.`,
      };

      state.handoffs.unshift(handoffRecord);
      if (state.handoffs.length > 40) state.handoffs.length = 40;

      emitEvent('failover:triggered', {
        runId,
        stepIndex: i,
        handoff: handoffRecord,
      });

      if (agent) {
        agent.status = 'handoff';
        agent.currentTask = `Handoff ${activeConnector.name} → ${fallback.name}`;
        emitEvent('agent:status', { agentId: agent.id, status: 'handoff', from: originalConnectorId, to: fallback.id });
      }

      activeConnector = fallback;
    }

    // Execute step (with live API quota catch as well)
    let result;
    try {
      result = await executeConnectorStep({
        connector: activeConnector,
        role: planStep.role,
        agentName: planStep.agentName,
        prompt: planStep.subPrompt || prompt,
        previousContext: accumulatedContext,
        handoffWork: partialDraft,
        continuationMode,
        attachedTools,
      });
    } catch (err) {
      if (err instanceof QuotaExhaustedError) {
        activeConnector.used = activeConnector.limit;
        const backup = pickBestConnector(state.connectors, planStep.role, [activeConnector.id]);
        if (backup) {
          failoverTriggered = true;
          runRecord.failoversCount += 1;
          handoffId = `ho-${Date.now()}-${i}`;
          const partial = err.partialWork || `Live API rate-limit hit on ${activeConnector.name}; preserved prompt & upstream context.`;
          state.handoffs.unshift({
            id: handoffId,
            timestamp: new Date().toISOString(),
            runId,
            fromConnector: activeConnector.id,
            toConnector: backup.id,
            role: planStep.role,
            reason: err.message,
            mode: continuationMode,
            preservedWork: partial,
            outcome: `${backup.name} completed the request.`,
          });
          emitEvent('failover:triggered', { runId, stepIndex: i, handoff: state.handoffs[0] });
          activeConnector = backup;
          result = await executeConnectorStep({
            connector: activeConnector,
            role: planStep.role,
            agentName: planStep.agentName,
            prompt: planStep.subPrompt || prompt,
            previousContext: accumulatedContext,
            handoffWork: partial,
            continuationMode,
            attachedTools,
          });
        } else {
          throw err;
        }
      } else {
        throw err;
      }
    }

    // Deduct usage
    const stepCost = activeConnector.costPerStep || 6;
    activeConnector.used = Math.min(activeConnector.limit, activeConnector.used + stepCost);
    activeConnector.tokensUsed += result.tokensUsed;

    const completedStep = {
      id: planStep.id,
      agentId: planStep.agentId,
      agentName: planStep.agentName,
      role: planStep.role,
      plannedConnector: originalConnectorId,
      actualConnector: activeConnector.id,
      failoverTriggered,
      handoffId,
      mode: result.mode,
      tokensUsed: result.tokensUsed,
      status: 'completed',
      summary: result.output,
    };

    runRecord.steps.push(completedStep);
    accumulatedContext += `\n[${planStep.agentName} via ${activeConnector.name}]: ${result.output}\n`;

    if (agent) {
      agent.status = 'idle';
      agent.currentTask = `Done via ${activeConnector.name}`;
      emitEvent('agent:status', { agentId: agent.id, status: 'idle', connectorId: activeConnector.id, task: agent.currentTask });
    }

    await saveState(state);
    emitEvent('step:completed', { runId, stepIndex: i, step: completedStep });
  }

  runRecord.status = 'completed';
  await saveState(state);
  emitEvent('run:completed', { runId, run: runRecord });
  return runRecord;
}
