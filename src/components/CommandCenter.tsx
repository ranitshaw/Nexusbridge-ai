import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Flame,
  Loader2,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import { api } from '../api';
import { AppState, AssistantPlan, PlanStep, RunRecord } from '../types';

interface Props {
  state: AppState;
  onStateUpdated: (next: AppState) => void;
  liveLogs: string[];
  initialTarget?: string;
}

const PRESET_COMMANDS = [
  {
    label: 'Cross-App Photo + Research + Code',
    target: '@team',
    prompt:
      'In Claude draft a futuristic AI desk app concept, pass the photo generation command to Gemini, let ChatGPT run competitor market research, and have Security audit our API keys.',
  },
  {
    label: 'Product Launch Campaign',
    target: '@team',
    prompt:
      'Plan a product launch PRD, design the hero visual banner, write high-converting marketing copy, and build the launch landing API.',
  },
  {
    label: 'Direct Designer Photo Task',
    target: '@Leo',
    prompt: 'Create a 4K dark-glass editorial hero photo concept and design tokens for our NexusBridge launch.',
  },
];

export const CommandCenter: React.FC<Props> = ({ state, onStateUpdated, liveLogs, initialTarget }) => {
  const [prompt, setPrompt] = useState(PRESET_COMMANDS[0].prompt);
  const [target, setTarget] = useState(initialTarget || '@team');

  React.useEffect(() => {
    if (initialTarget) setTarget(initialTarget);
  }, [initialTarget]);
  const [continuationMode, setContinuationMode] = useState<'continue' | 'fresh'>(
    state.settings.defaultContinuationMode
  );
  const [simulateFailoverStep, setSimulateFailoverStep] = useState<number | null>(null);
  const [plan, setPlan] = useState<AssistantPlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [latestRun, setLatestRun] = useState<RunRecord | null>(state.runs[0] || null);
  const [error, setError] = useState('');

  const enabledAgents = state.agents.filter((a) => a.enabled);

  async function handlePlanAndMaybeRun(e?: React.FormEvent) {
    e?.preventDefault();
    if (!prompt.trim()) return;
    setError('');
    setPlanning(true);
    try {
      const nextPlan = await api.planTask({ prompt, target, continuationMode });
      setPlan(nextPlan);
      if (state.settings.assistantMode === 'autopilot') {
        await runPlan(nextPlan.steps);
      }
    } catch (err: any) {
      setError(err.message || 'Planning failed');
    } finally {
      setPlanning(false);
    }
  }

  async function runPlan(stepsToRun: PlanStep[]) {
    setError('');
    setExecuting(true);
    try {
      const res = await api.executeRun({
        prompt,
        target,
        steps: stepsToRun,
        continuationMode,
        simulateFailoverOnStepIndex: simulateFailoverStep,
      });
      setLatestRun(res.run);
      onStateUpdated(res.state);
    } catch (err: any) {
      setError(err.message || 'Execution failed');
    } finally {
      setExecuting(false);
    }
  }

  function updateStepConnector(stepId: string, connectorId: string) {
    if (!plan) return;
    setPlan({
      ...plan,
      steps: plan.steps.map((s) => (s.id === stepId ? { ...s, selectedConnector: connectorId } : s)),
    });
  }

  function acceptAllSuggestions() {
    if (!plan) return;
    setPlan({
      ...plan,
      steps: plan.steps.map((s) => ({ ...s, selectedConnector: s.suggestedConnector })),
    });
  }

  async function toggleAssistantMode(mode: 'autopilot' | 'copilot') {
    const next = await api.updateSettings({ assistantMode: mode });
    onStateUpdated(next);
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 tab-enter">
      {/* Left: Designated Command Area & Assistant Planner */}
      <div className="xl:col-span-7 space-y-5">
        <div className="premium-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Bot className="w-5 h-5 text-violet-400" />
                Designated Command Area & Personal AI Assistant
              </h2>
              <p className="text-xs text-slate-400">
                Command the whole team (`@team`), a specific office agent, or any AI app. Nexus suggests the best connector per role and lets you customize.
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => toggleAssistantMode('copilot')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  state.settings.assistantMode === 'copilot'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Co-Pilot (Suggest & Choose)
              </button>
              <button
                onClick={() => toggleAssistantMode('autopilot')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  state.settings.assistantMode === 'autopilot'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Auto-Pilot
              </button>
            </div>
          </div>

          {/* Preset Prompt Chips */}
          <div className="flex flex-wrap gap-2">
            {PRESET_COMMANDS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setPrompt(preset.prompt);
                  setTarget(preset.target);
                  setPlan(null);
                }}
                className="text-xs px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-indigo-300 border border-slate-700/80 transition flex items-center gap-1.5"
              >
                <Sparkles className="w-3 h-3" />
                {preset.label}
              </button>
            ))}
          </div>

          {/* Target + Continuation Policy Controls */}
          <form onSubmit={handlePlanAndMaybeRun} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                  Command Target (Agent, App, or Whole Team)
                </label>
                <select
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="@team">@team — Whole AI Office Team (Collaborative)</option>
                  <optgroup label="Specific Office Agents">
                    {enabledAgents.map((a) => (
                      <option key={a.id} value={`@${a.name}`}>
                        @{a.name} — {a.title} ({a.primaryConnector})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Direct AI Connectors">
                    {state.connectors.map((c) => (
                      <option key={c.id} value={`@${c.id}`}>
                        @{c.name} Direct ({c.connected ? `${c.limit - c.used} credits left` : 'Offline'})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                  On Limit Exhaustion Failover
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-700">
                  <button
                    type="button"
                    onClick={() => setContinuationMode('continue')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition ${
                      continuationMode === 'continue'
                        ? 'bg-emerald-600/90 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Continue Prior Work
                  </button>
                  <button
                    type="button"
                    onClick={() => setContinuationMode('fresh')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition ${
                      continuationMode === 'fresh'
                        ? 'bg-amber-600/90 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Start Fresh
                  </button>
                </div>
              </div>
            </div>

            <div>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Give a command across apps or to the team... e.g. 'Claude architect the app, Gemini generate the hero photo, ChatGPT research pricing'"
                className="w-full rounded-xl bg-slate-950/90 border border-slate-700 px-3.5 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={simulateFailoverStep !== null}
                  onChange={(e) => setSimulateFailoverStep(e.target.checked ? 0 : null)}
                  className="rounded border-slate-600 bg-slate-900 text-rose-500 focus:ring-rose-500"
                />
                <Flame className="w-3.5 h-3.5 text-rose-400" />
                Simulate mid-task limit hit on Step 1 (demo zero-waste handoff)
              </label>

              <button
                type="submit"
                disabled={planning || executing || !prompt.trim()}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-50 transition shadow-lg shadow-indigo-900/30"
              >
                {planning || executing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : state.settings.assistantMode === 'autopilot' ? (
                  <Play className="w-4 h-4" />
                ) : (
                  <Wand2 className="w-4 h-4" />
                )}
                {state.settings.assistantMode === 'autopilot' ? 'Analyze & Auto-Run' : 'Ask Nexus to Plan & Suggest'}
              </button>
            </div>
          </form>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}
        </div>

        {/* Nexus Assistant Plan & Role Selector */}
        {plan && (
          <div className="premium-card rounded-2xl p-5 space-y-4 border-violet-500/30">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-500/20 text-violet-300 border border-violet-400/30">
                    NEXUS PERSONAL ASSISTANT
                  </span>
                  {plan.crossAppDetected && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      Cross-App Delegation Ready
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-200 mt-2">{plan.assistantSummary}</p>
              </div>

              <button
                onClick={acceptAllSuggestions}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-400/30 transition flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" /> Apply Nexus Suggestions
              </button>
            </div>

            {/* Suggestions box */}
            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Assistant Guidance & Role Recommendations
              </p>
              {plan.suggestions.map((s, idx) => (
                <p key={idx} className="text-xs text-indigo-200 flex items-start gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
                  <span>{s}</span>
                </p>
              ))}
            </div>

            {/* Editable Steps Table */}
            <div className="space-y-2.5">
              {plan.steps.map((step, idx) => {
                const selectedConn = state.connectors.find((c) => c.id === step.selectedConnector);
                const isSuggested = step.selectedConnector === step.suggestedConnector;
                return (
                  <div
                    key={step.id}
                    className="rounded-xl bg-slate-900/75 border border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-slate-800 text-[11px] font-bold flex items-center justify-center text-slate-300">
                          {idx + 1}
                        </span>
                        <span className="text-sm font-semibold text-white">{step.agentName}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          Role: {step.role}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 pl-7">{step.reason}</p>
                    </div>

                    <div className="flex items-center gap-2 pl-7 sm:pl-0">
                      <select
                        value={step.selectedConnector}
                        onChange={(e) => updateStepConnector(step.id, e.target.value)}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                      >
                        {state.connectors.map((c) => {
                          const rem = Math.max(0, c.limit - c.used);
                          return (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.connected ? `${rem} left` : 'Offline'})
                              {c.id === step.suggestedConnector ? ' ★ Suggested' : ''}
                            </option>
                          );
                        })}
                      </select>
                      {isSuggested && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          Optimal
                        </span>
                      )}
                      {selectedConn && selectedConn.used >= selectedConn.limit && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          Auto-Failover Ready
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => runPlan(plan.steps)}
                disabled={executing}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition"
              >
                {executing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Execute Collaborative Pipeline
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right: Live Execution Stream & Outputs */}
      <div className="xl:col-span-5 space-y-5">
        <div className="premium-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" />
              Live Pipeline Output & Failover Trace
            </h3>
            {executing && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center gap-1.5">
                <RefreshCw className="w-3 h-3 animate-spin" /> Running
              </span>
            )}
          </div>

          {latestRun ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-indigo-300">{latestRun.target}</span>
                  <span className="text-slate-400">
                    Policy: <strong className="text-slate-200">{latestRun.continuationMode}</strong>
                  </span>
                </div>
                <p className="text-slate-300">{latestRun.prompt}</p>
              </div>

              <div className="space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
                {latestRun.steps.map((s, idx) => (
                  <div
                    key={s.id}
                    className={`rounded-xl p-3.5 border ${
                      s.failoverTriggered
                        ? 'bg-amber-950/20 border-amber-500/35'
                        : 'bg-slate-900/75 border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <span className="text-slate-400">#{idx + 1}</span>
                        <span>{s.agentName}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        {s.failoverTriggered ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                            {s.plannedConnector} <ArrowRight className="w-3 h-3" /> {s.actualConnector} (Saved!)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                            {s.actualConnector}
                          </span>
                        )}
                        <span className="text-slate-400">{s.tokensUsed} tok</span>
                      </div>
                    </div>
                    <pre className="text-xs text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
                      {s.summary}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">Run a command to view cross-app outputs here.</p>
          )}
        </div>

        {/* Real-time SSE Event Ticker */}
        <div className="premium-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-indigo-400" /> Real-Time Bridge Event Stream
            </h4>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <div className="bg-slate-950 rounded-xl border border-slate-800 p-3 h-40 overflow-y-auto font-mono text-[11px] space-y-1 text-slate-300">
            {liveLogs.length === 0 ? (
              <p className="text-slate-500">Listening for orchestration events...</p>
            ) : (
              liveLogs.map((line, i) => (
                <div key={i} className="leading-snug">
                  {line}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
