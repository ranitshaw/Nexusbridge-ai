import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  Building2,
  Cable,
  CheckCircle2,
  Flame,
  KeyRound,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { NexusLogo } from './NexusLogo';

export type GuideTabTarget = 'dashboard' | 'command' | 'workflow' | 'office' | 'vault';

interface Props {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: GuideTabTarget) => void;
}

const STEPS = [
  {
    id: 'connect',
    badge: 'Step 1 of 4',
    title: 'Connect ChatGPT, Claude, Gemini, Antigravity & Tools',
    icon: KeyRound,
    accent: 'from-amber-500 to-orange-500',
    summary:
      'NexusBridge works immediately out of the box in zero-cost Bridge Mode, or you can plug in real API keys, MCP servers, and web accounts.',
    bullets: [
      'Open "Accounts, MCP & Keys" to paste optional OpenAI, Anthropic, or Google Gemini API keys (stored locally and masked).',
      'Toggle any AI app Connected / Disconnected on the Dashboard or right inside the n8n Bridge Diagram.',
      'Add stdio/SSE/HTTP MCP servers (Chrome DevTools, GitHub, Notion) and test live website reachability with one click.',
    ],
    ctaLabel: 'Open Accounts & Keys Vault',
    ctaTab: 'vault' as GuideTabTarget,
  },
  {
    id: 'command',
    badge: 'Step 2 of 4',
    title: 'Cross-App Commands & Nexus Personal Assistant',
    icon: Terminal,
    accent: 'from-indigo-500 to-violet-500',
    summary:
      'Send one prompt across multiple AI apps—for example, let Claude draft the concept, Gemini generate the photo, and ChatGPT do market research.',
    bullets: [
      'Choose your target: @team (whole office), a specific specialist (@Maya, @Leo, @Aria), or a direct AI app.',
      'In Co-Pilot mode, Nexus suggests the strongest AI for each role and explains why—you can accept or swap any connector before running.',
      'Switch to Auto-Pilot mode anytime when you want Nexus to decide roles and execute immediately.',
    ],
    ctaLabel: 'Try Command & Assistant',
    ctaTab: 'command' as GuideTabTarget,
  },
  {
    id: 'failover',
    badge: 'Step 3 of 4',
    title: 'Usage Limits & Zero-Waste Automatic Failover',
    icon: Flame,
    accent: 'from-rose-500 to-amber-500',
    summary:
      'Never lose work when an AI hits its quota or rate limit. Nexus captures partial work and hands it off seamlessly to the next best AI.',
    bullets: [
      'Watch real-time credit & token meters on the Dashboard. Click "Hit Limit" on any card to simulate quota exhaustion.',
      'Choose "Continue Prior Work" (backup AI inherits partial outputs and finishes) or "Start Fresh" in the Command Center.',
      'Inspect every saved transition inside the Zero-Waste Failover Ledger.',
    ],
    ctaLabel: 'View Live Usage Dashboard',
    ctaTab: 'dashboard' as GuideTabTarget,
  },
  {
    id: 'diagram-office',
    badge: 'Step 4 of 4',
    title: 'Visual Bridge Diagram (n8n) & Animated AI Office',
    icon: Building2,
    accent: 'from-emerald-500 to-cyan-500',
    summary:
      'Visually wire your AI routing graph like n8n, or watch your AI team collaborate inside a live animated studio.',
    bullets: [
      'In "n8n Bridge Diagram", drag nodes smoothly, click "Connect Wire" to link two apps, click × on any wire to disconnect, or toggle nodes off.',
      'In "AI Office Studio", watch PM, Designer, Engineer, Marketer & Security collaborate—and click "Add Office Agent" or remove agents anytime.',
      'Click "Simulate Team Sync" in the Office or "Test Flow Pulse" in the Diagram to preview live animations.',
    ],
    ctaLabel: 'Explore AI Office Studio',
    ctaTab: 'office' as GuideTabTarget,
  },
];

export const GuideModal: React.FC<Props> = ({ open, onClose, onNavigate }) => {
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const step = STEPS[stepIdx];
  const Icon = step.icon;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="premium-card rounded-3xl w-full max-w-2xl overflow-hidden border border-slate-700/80 shadow-2xl tab-enter">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800/90 flex items-center justify-between bg-slate-900/70">
          <div className="flex items-center gap-2.5">
            <NexusLogo size={34} showWordmark={false} />
            <div>
              <h2 className="text-sm font-bold text-white">New User Quick-Start Guide</h2>
              <p className="text-[11px] text-slate-400">Learn how to connect accounts, delegate roles & prevent quota loss</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Pills */}
        <div className="px-6 pt-4 flex flex-wrap gap-2">
          {STEPS.map((s, idx) => (
            <button
              key={s.id}
              onClick={() => setStepIdx(idx)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition flex items-center gap-1.5 ${
                idx === stepIdx
                  ? 'bg-indigo-600 text-white'
                  : idx < stepIdx
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
              }`}
            >
              {idx < stepIdx ? <CheckCircle2 className="w-3.5 h-3.5" /> : <span>{idx + 1}.</span>}
              <span>{s.id === 'diagram-office' ? 'Diagram & Office' : s.id.charAt(0).toUpperCase() + s.id.slice(1)}</span>
            </button>
          ))}
        </div>

        {/* Active Step Content */}
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-4">
            <div
              className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${step.accent} flex items-center justify-center text-white shrink-0 shadow-lg`}
            >
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">{step.badge}</span>
              <h3 className="text-lg font-bold text-white mt-0.5">{step.title}</h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">{step.summary}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-950/80 border border-slate-800/90 p-4 space-y-2.5">
            {step.bullets.map((b, i) => (
              <div key={i} className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                <span>{b}</span>
              </div>
            ))}
          </div>

          {/* Quick Tip Box */}
          <div className="rounded-xl bg-indigo-500/10 border border-indigo-400/25 px-4 py-2.5 text-[11px] text-indigo-200 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-indigo-300 shrink-0" />
              No API keys are required to test the full multi-AI orchestration, n8n wiring, and AI Office!
            </span>
            <button
              onClick={() => {
                onNavigate(step.ctaTab);
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shrink-0 flex items-center gap-1 transition"
            >
              {step.ctaLabel} <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800/90 bg-slate-900/50 flex items-center justify-between">
          <button
            onClick={() => {
              onNavigate('workflow');
              onClose();
            }}
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1.5"
          >
            <Cable className="w-3.5 h-3.5" /> Jump to Visual Diagram
          </button>
          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                onClick={() => setStepIdx((i) => i - 1)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                Previous
              </button>
            )}
            {stepIdx < STEPS.length - 1 ? (
              <button
                onClick={() => setStepIdx((i) => i + 1)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5"
              >
                Next Step <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                Start Using NexusBridge
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
