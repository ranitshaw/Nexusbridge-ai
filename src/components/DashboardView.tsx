import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  Cable,
  CheckCircle2,
  Cpu,
  Flame,
  KeyRound,
  Layers,
  Power,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import { AppState, Connector } from '../types';

interface Props {
  state: AppState;
  onToggleConnector: (c: Connector) => void;
  onExhaustConnector: (id: string) => void;
  onResetQuota: (id: string) => void;
  onOpenVault: () => void;
  onOpenCommand: () => void;
  onOpenWorkflow: () => void;
  onOpenOffice: () => void;
  onOpenGuide: () => void;
}

const QuotaRing: React.FC<{ pct: number; color: string }> = ({ pct, color }) => {
  const r = 18;
  const c = 2 * Math.PI * r;
  const dash = c - (pct / 100) * c;
  return (
    <svg width="46" height="46" className="-rotate-90 shrink-0">
      <circle cx="23" cy="23" r={r} fill="none" stroke="rgba(148,163,184,0.14)" strokeWidth="4" />
      <circle
        cx="23"
        cy="23"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={dash}
        style={{ transition: 'stroke-dashoffset 450ms ease' }}
      />
    </svg>
  );
};

export const DashboardView: React.FC<Props> = ({
  state,
  onToggleConnector,
  onExhaustConnector,
  onResetQuota,
  onOpenVault,
  onOpenCommand,
  onOpenWorkflow,
  onOpenOffice,
  onOpenGuide,
}) => {
  const [showOnboarding, setShowOnboarding] = useState(
    () => localStorage.getItem('nexusbridge_hide_checklist') !== '1'
  );

  const connectedCount = state.connectors.filter((c) => c.connected).length;
  const totalLimit = state.connectors.reduce((acc, c) => acc + c.limit, 0);
  const totalUsed = state.connectors.reduce((acc, c) => acc + c.used, 0);
  const remainingCredits = Math.max(0, totalLimit - totalUsed);
  const activeAgents = state.agents.filter((a) => a.enabled).length;

  function dismissChecklist() {
    localStorage.setItem('nexusbridge_hide_checklist', '1');
    setShowOnboarding(false);
  }

  return (
    <div className="space-y-6 tab-enter">
      {/* New User Quick-Start Banner */}
      {showOnboarding && (
        <div className="premium-card rounded-2xl p-4 sm:p-5 border border-indigo-500/30 bg-gradient-to-r from-indigo-950/60 via-[#0e1528] to-violet-950/50">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  New User Quick Start
                </span>
                <span className="text-xs text-slate-400">Ready in Bridge Mode — no API key required to try</span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                How to use NexusBridge AI in 4 quick steps
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onOpenGuide}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 transition"
              >
                <BookOpen className="w-3.5 h-3.5" /> Interactive Guide
              </button>
              <button
                onClick={dismissChecklist}
                title="Hide quick start"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4">
            <button
              onClick={onOpenVault}
              className="text-left rounded-xl bg-[#090e1c] hover:bg-slate-900 border border-slate-800 hover:border-amber-500/40 p-3 transition group"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                <span className="flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" /> 1. Connect Accounts
                </span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Add OpenAI/Claude/Gemini keys, MCP servers & websites.
              </p>
            </button>

            <button
              onClick={onOpenCommand}
              className="text-left rounded-xl bg-[#090e1c] hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 p-3 transition group"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-indigo-300">
                <span className="flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5" /> 2. Delegate Tasks
                </span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Send prompts to @team or one app and let Nexus suggest roles.
              </p>
            </button>

            <button
              onClick={onOpenWorkflow}
              className="text-left rounded-xl bg-[#090e1c] hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/40 p-3 transition group"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-cyan-300">
                <span className="flex items-center gap-1.5">
                  <Cable className="w-3.5 h-3.5" /> 3. Wire Diagram
                </span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Drag n8n-style nodes & connect/disconnect AI routes visually.
              </p>
            </button>

            <button
              onClick={onOpenOffice}
              className="text-left rounded-xl bg-[#090e1c] hover:bg-slate-900 border border-slate-800 hover:border-pink-500/40 p-3 transition group"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-pink-300">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" /> 4. AI Office Team
                </span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Watch agents sync live and add/remove roles anytime.
              </p>
            </button>
          </div>
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="premium-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-400">Connected Bridges</p>
            <p className="text-2xl font-bold mt-1 text-white">
              {connectedCount} <span className="text-sm font-normal text-slate-400">/ {state.connectors.length} apps</span>
            </p>
            <p className="text-xs text-emerald-400 mt-1 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Multi-model mesh active
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="premium-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-400">Pooled Quota Left</p>
            <p className="text-2xl font-bold mt-1 text-white">
              {remainingCredits} <span className="text-sm font-normal text-slate-400">credits</span>
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {totalUsed} / {totalLimit} used across providers
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-300">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="premium-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-400">Zero-Waste Handoffs</p>
            <p className="text-2xl font-bold mt-1 text-white">{state.handoffs.length}</p>
            <p className="text-xs text-amber-400 mt-1 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> 100% context preserved
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/25 flex items-center justify-center text-amber-300">
            <Zap className="w-5 h-5" />
          </div>
        </div>

        <div className="premium-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-400">AI Office Workforce</p>
            <p className="text-2xl font-bold mt-1 text-white">
              {activeAgents} <span className="text-sm font-normal text-slate-400">active agents</span>
            </p>
            <p className="text-xs text-violet-300 mt-1">
              {state.integrations.mcpServers.filter((m) => m.enabled).length} MCP •{' '}
              {state.integrations.websites.filter((w) => w.connected).length} Websites
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center text-violet-300">
            <Cpu className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Connector Cards Grid */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              Connected AI Bridges & Live Usage Limits
            </h2>
            <p className="text-xs text-slate-400">
              Monitor remaining quota per app. Click <strong className="text-slate-200">Hit Limit</strong> to test automatic zero-waste handoff.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenVault}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
            >
              Manage API Keys & Accounts
            </button>
            <button
              onClick={onOpenCommand}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition flex items-center gap-1.5"
            >
              Launch Command <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.connectors.map((c) => {
            const pct = Math.min(100, Math.round((c.used / Math.max(1, c.limit)) * 100));
            const remaining = Math.max(0, c.limit - c.used);
            const isExhausted = remaining === 0;
            const isWarning = pct >= 80 && !isExhausted;
            const meterColor = isExhausted ? '#f43f5e' : isWarning ? '#f59e0b' : c.color;

            return (
              <div
                key={c.id}
                className={`premium-card rounded-2xl p-5 border ${
                  !c.connected
                    ? 'opacity-65 border-slate-800'
                    : isExhausted
                    ? 'border-rose-500/45'
                    : 'border-slate-800/90'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="relative flex items-center justify-center">
                      <QuotaRing pct={pct} color={meterColor} />
                      <span
                        className="absolute text-[11px] font-bold"
                        style={{ color: c.color }}
                      >
                        {c.name.slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-white">{c.name}</h3>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                          {c.model}
                        </span>
                        {c.preferLive && c.hasApiKey ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            LIVE API
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                            BRIDGE MODE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {c.provider} • {c.accountLabel} • {c.tier}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => onToggleConnector(c)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border transition ${
                      c.connected
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                        : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {c.connected ? 'Connected' : 'Disconnected'}
                  </button>
                </div>

                {/* Usage Meter */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-300 font-medium">
                      Usage: {c.used} / {c.limit} credits ({pct}%)
                    </span>
                    <span
                      className={`font-medium ${
                        isExhausted ? 'text-rose-400' : isWarning ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {isExhausted ? 'LIMIT REACHED (Failover Active)' : `${remaining} left • Resets ${c.resetIn}`}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: meterColor }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
                    <span>Tokens: {(c.tokensUsed / 1000).toFixed(1)}k / {(c.tokensLimit / 1000).toFixed(0)}k</span>
                    <span>Avg Latency: {c.avgLatencyMs}ms</span>
                  </div>
                </div>

                {/* Features */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {c.features.slice(0, 4).map((feat) => (
                    <span
                      key={feat}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-slate-900 text-slate-300 border border-slate-800"
                    >
                      {feat}
                    </span>
                  ))}
                </div>

                {/* Quick Quota Actions */}
                <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-400">
                    Best at: <span className="text-slate-200 font-medium">{c.strengths.slice(0, 3).join(', ')}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onExhaustConnector(c.id)}
                      disabled={isExhausted}
                      title="Simulate hitting 100% usage limit to test automatic zero-waste failover"
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 disabled:opacity-40 transition flex items-center gap-1"
                    >
                      <Flame className="w-3 h-3" /> Hit Limit
                    </button>
                    <button
                      onClick={() => onResetQuota(c.id)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Refill
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Split: Zero-Waste Handoffs & Recent Runs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="premium-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              Zero-Waste Failover & Context Handoffs
            </h3>
            <span className="text-xs text-slate-400">{state.handoffs.length} saved</span>
          </div>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {state.handoffs.map((h) => (
              <div key={h.id} className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 font-medium text-white">
                    <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 uppercase text-[10px]">
                      {h.fromConnector}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 uppercase text-[10px]">
                      {h.toConnector}
                    </span>
                    <span className="text-slate-400">({h.role})</span>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300">
                    {h.mode === 'continue' ? 'Continued Work' : 'Started Fresh'}
                  </span>
                </div>
                <p className="text-xs text-amber-300/90">{h.reason}</p>
                <p className="text-xs text-slate-300 bg-slate-950 rounded-lg p-2 border border-slate-800">
                  <span className="text-slate-500 font-medium">Preserved Work: </span>
                  {h.preservedWork}
                </p>
                <p className="text-[11px] text-emerald-400">{h.outcome}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="premium-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-400" />
              Recent Multi-App Orchestration Runs
            </h3>
            <span className="text-xs text-slate-400">{state.runs.length} runs</span>
          </div>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {state.runs.map((run) => (
              <div key={run.id} className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    {run.target}
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    {run.failoversCount > 0 && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                        {run.failoversCount} Failover Saved
                      </span>
                    )}
                    <span className="text-emerald-400 font-medium uppercase">{run.status}</span>
                  </div>
                </div>
                <p className="text-xs text-slate-200 line-clamp-2">{run.prompt}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {run.steps.map((s) => (
                    <span
                      key={s.id}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300"
                    >
                      {s.role}:{' '}
                      <strong className="text-white">
                        {s.failoverTriggered ? `${s.plannedConnector}→${s.actualConnector}` : s.actualConnector}
                      </strong>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
