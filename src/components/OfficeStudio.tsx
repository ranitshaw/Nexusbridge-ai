import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  MessageSquare,
  Monitor,
  Plus,
  Power,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import { AppState, OfficeAgent } from '../types';

interface Props {
  state: AppState;
  onStateUpdated: (next: AppState) => void;
  onCommandAgent: (agentName: string) => void;
}

interface RelayPulse {
  id: string;
  path: string;
  color: string;
}

const ROLE_OPTIONS = [
  { value: 'product-management', label: 'Product Management' },
  { value: 'image-gen', label: 'Visual Design & Photo Gen' },
  { value: 'coding', label: 'Full-Stack Engineering' },
  { value: 'marketing', label: 'Marketing & Growth' },
  { value: 'research', label: 'Deep Research & Analysis' },
  { value: 'security', label: 'Security & Compliance' },
  { value: 'automation', label: 'Automation & MCP Ops' },
];

export const OfficeStudio: React.FC<Props> = ({ state, onStateUpdated, onCommandAgent }) => {
  const [selectedId, setSelectedId] = useState<string>(state.agents[0]?.id || 'orchestrator');
  const [showAddModal, setShowAddModal] = useState(false);
  const [pulses, setPulses] = useState<RelayPulse[]>([]);
  const [activeDeskIds, setActiveDeskIds] = useState<string[]>([]);
  const [bubbles, setBubbles] = useState<Record<string, string>>({});
  const [syncing, setSyncing] = useState(false);
  const timersRef = useRef<number[]>([]);

  const [officeChat, setOfficeChat] = useState<string[]>([
    'Nexus: Welcome to the AI Collaboration Office! Click "Simulate Team Sync" to watch live inter-agent handoffs.',
    'Maya (PM) → Leo (Design): Passing launch brief to Gemini Imagen pod.',
    'Aria (Eng) → Kael (Security): Ready for automated key & API audit.',
  ]);

  const [newAgent, setNewAgent] = useState({
    name: '',
    title: '',
    department: 'Operations',
    roleKey: 'research',
    primaryConnector: 'chatgpt',
    fallbackConnector: 'gemini',
    color: '#06b6d4',
    systemPrompt: '',
  });

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const selectedAgent = state.agents.find((a) => a.id === selectedId) || state.agents[0];

  function simulateOfficeChoreography() {
    if (syncing) return;
    const enabled = state.agents.filter((a) => a.enabled);
    if (enabled.length < 2) return;

    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    setSyncing(true);

    const hub = enabled.find((a) => a.id === 'orchestrator') || enabled[0];
    const peers = enabled.filter((a) => a.id !== hub.id);

    // Stage 1: Nexus Hub analyzes and dispatches curved packets
    setActiveDeskIds([hub.id]);
    setBubbles({ [hub.id]: 'Analyzing roles & routing...' });

    peers.forEach((peer, idx) => {
      const t1 = window.setTimeout(() => {
        const cx = (hub.x + peer.x) / 2;
        const cy = Math.min(hub.y, peer.y) - 10;
        const path = `M ${hub.x} ${hub.y} Q ${cx} ${cy}, ${peer.x} ${peer.y}`;
        const pulseId = `pulse-${Date.now()}-${idx}`;
        const conn = state.connectors.find((c) => c.id === peer.primaryConnector);

        setPulses((prev) => [...prev, { id: pulseId, path, color: peer.color }]);
        setActiveDeskIds((prev) => [...new Set([...prev, peer.id])]);
        setBubbles((prev) => ({
          ...prev,
          [peer.id]: `Running ${peer.roleKey} on ${conn?.name || peer.primaryConnector}...`,
        }));
        setOfficeChat((prev) =>
          [`${hub.name} → ${peer.name} (${peer.department}): Dispatched ${peer.roleKey} via ${conn?.name || peer.primaryConnector}`, ...prev].slice(0, 12)
        );
      }, idx * 450 + 250);
      timersRef.current.push(t1);
    });

    const tEnd = window.setTimeout(() => {
      setPulses([]);
      setActiveDeskIds([]);
      setBubbles({});
      setSyncing(false);
      setOfficeChat((prev) => ['Nexus: Team sync completed — all departments aligned.', ...prev].slice(0, 12));
    }, peers.length * 450 + 2200);
    timersRef.current.push(tEnd);
  }

  async function handleAddAgent(e: React.FormEvent) {
    e.preventDefault();
    if (!newAgent.name.trim()) return;
    const next = await api.addAgent({
      ...newAgent,
      name: newAgent.name.trim(),
      title: newAgent.title.trim() || 'Specialist Agent',
      systemPrompt: newAgent.systemPrompt.trim() || 'Collaborate across the AI office.',
    });
    onStateUpdated(next);
    setOfficeChat((prev) => [
      `Nexus: Welcomed ${newAgent.name.trim()} (${newAgent.department}) to the AI Office!`,
      ...prev,
    ]);
    setNewAgent({
      name: '',
      title: '',
      department: 'Operations',
      roleKey: 'research',
      primaryConnector: 'chatgpt',
      fallbackConnector: 'gemini',
      color: '#06b6d4',
      systemPrompt: '',
    });
    setShowAddModal(false);
  }

  async function handleUpdateAgent(agent: OfficeAgent, patch: Partial<OfficeAgent>) {
    const next = await api.updateAgent(agent.id, patch);
    onStateUpdated(next);
  }

  async function handleRemoveAgent(agentId: string) {
    const removed = state.agents.find((a) => a.id === agentId);
    const next = await api.deleteAgent(agentId);
    onStateUpdated(next);
    if (removed) {
      setOfficeChat((prev) => [`Nexus: Removed ${removed.name} from the office roster.`, ...prev]);
    }
    setSelectedId('orchestrator');
  }

  return (
    <div className="space-y-4 tab-enter">
      {/* Header Bar */}
      <div className="premium-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-pink-400" />
            Animated AI Office — Multi-Agent Collaboration Studio
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Watch PM, Designer, Engineer, Marketer & Security collaborate across desks. Hire new agents or remove any role anytime.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={simulateOfficeChoreography}
            disabled={syncing}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white flex items-center gap-1.5 disabled:opacity-60 transition"
          >
            <Sparkles className="w-3.5 h-3.5" /> {syncing ? 'Syncing Office...' : 'Simulate Team Sync'}
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition"
          >
            <UserPlus className="w-3.5 h-3.5" /> Add Office Agent
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Architectural Cyber-Office Floorplan */}
        <div className="xl:col-span-8 relative h-[560px] rounded-2xl premium-card grid-bg overflow-hidden">
          {/* Subtle Architectural Floor Zones */}
          <div className="absolute inset-4 rounded-2xl border border-slate-800/70 pointer-events-none">
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-800/60" />
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-slate-800/60" />
          </div>

          <div className="absolute top-3 left-4 text-[10px] font-semibold uppercase tracking-widest text-blue-300/75 bg-blue-500/10 border border-blue-400/20 px-2.5 py-1 rounded-full">
            Product & Design Wing
          </div>
          <div className="absolute top-3 right-4 text-[10px] font-semibold uppercase tracking-widest text-amber-300/75 bg-amber-500/10 border border-amber-400/20 px-2.5 py-1 rounded-full">
            Engineering Pod
          </div>
          <div className="absolute bottom-3 left-4 text-[10px] font-semibold uppercase tracking-widest text-emerald-300/75 bg-emerald-500/10 border border-emerald-400/20 px-2.5 py-1 rounded-full">
            Marketing & Research Lounge
          </div>
          <div className="absolute bottom-3 right-4 text-[10px] font-semibold uppercase tracking-widest text-rose-300/75 bg-rose-500/10 border border-rose-400/20 px-2.5 py-1 rounded-full">
            Security & QA Vault
          </div>

          {/* Smooth Curved SVG Comms Paths & GPU AnimateMotion Orbs */}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
            {state.agents
              .filter((a) => a.enabled && a.id !== 'orchestrator')
              .map((agent) => {
                const hub = state.agents.find((a) => a.id === 'orchestrator');
                if (!hub) return null;
                const cx = (hub.x + agent.x) / 2;
                const cy = Math.min(hub.y, agent.y) - 10;
                const d = `M ${hub.x} ${hub.y} Q ${cx} ${cy}, ${agent.x} ${agent.y}`;
                const isActive =
                  activeDeskIds.includes(agent.id) || agent.status === 'working' || agent.status === 'handoff';

                return (
                  <path
                    key={`arc-${agent.id}`}
                    d={d}
                    fill="none"
                    stroke={agent.status === 'handoff' ? '#f59e0b' : isActive ? agent.color : '#334155'}
                    strokeWidth={isActive ? '0.5' : '0.25'}
                    strokeDasharray="1.4 1.2"
                    opacity={isActive ? 0.9 : 0.4}
                  />
                );
              })}

            {pulses.map((p) => (
              <g key={p.id}>
                <circle r="1.4" fill={p.color}>
                  <animateMotion dur="1.1s" repeatCount="2" path={p.path} />
                </circle>
                <circle r="0.7" fill="#ffffff">
                  <animateMotion dur="1.1s" repeatCount="2" path={p.path} />
                </circle>
              </g>
            ))}
          </svg>

          {/* Agent Workstations */}
          {state.agents.map((agent) => {
            const connector = state.connectors.find((c) => c.id === agent.primaryConnector);
            const isSelected = selectedAgent?.id === agent.id;
            const isActive =
              activeDeskIds.includes(agent.id) || agent.status === 'working' || agent.status === 'handoff';
            const liveBubble = bubbles[agent.id];

            return (
              <div
                key={agent.id}
                onClick={() => setSelectedId(agent.id)}
                style={{ left: `${agent.x}%`, top: `${agent.y}%`, willChange: 'transform' }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 w-48 cursor-pointer transition-transform duration-200 ${
                  agent.enabled ? 'opacity-100' : 'opacity-40 grayscale'
                } ${isSelected ? 'z-30 scale-[1.04]' : 'z-20 hover:scale-[1.03]'}`}
              >
                {/* Floating Comms Bubble */}
                {liveBubble && (
                  <div className="mb-1.5 mx-auto w-fit max-w-[188px] px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[10px] font-medium shadow-lg flex items-center gap-1.5 tab-enter">
                    <span className="truncate">{liveBubble}</span>
                    <span className="flex gap-0.5 shrink-0">
                      <span className="w-1 h-1 rounded-full bg-white typing-dot-1" />
                      <span className="w-1 h-1 rounded-full bg-white typing-dot-2" />
                      <span className="w-1 h-1 rounded-full bg-white typing-dot-3" />
                    </span>
                  </div>
                )}

                <div
                  className={`rounded-2xl p-3 bg-[#0d1426] border shadow-xl ${
                    isSelected ? 'ring-2 ring-indigo-400/70' : ''
                  } ${isActive ? 'float-smooth' : ''}`}
                  style={{ borderColor: isActive ? agent.color : 'rgba(148,163,184,0.18)' }}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="relative shrink-0">
                      {isActive && agent.enabled && (
                        <span
                          className="absolute inset-0 rounded-xl agent-halo"
                          style={{ backgroundColor: agent.color }}
                        />
                      )}
                      <div
                        className="relative w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs"
                        style={{
                          background: `linear-gradient(135deg, ${agent.color}, #0b1120)`,
                          border: `1px solid ${agent.color}`,
                        }}
                      >
                        {agent.id === 'orchestrator' ? <Bot className="w-4 h-4" /> : agent.name.slice(0, 2).toUpperCase()}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-bold text-white truncate">{agent.name}</p>
                        <Monitor className="w-3 h-3 shrink-0" style={{ color: isActive ? agent.color : '#64748b' }} />
                      </div>
                      <p className="text-[10px] text-slate-400 truncate">{agent.title}</p>
                    </div>
                  </div>

                  {/* Desk Badge & Current Task */}
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span
                      className="px-1.5 py-0.5 rounded font-semibold"
                      style={{
                        backgroundColor: `${connector?.color || '#6366f1'}22`,
                        color: connector?.color || '#a5b4fc',
                      }}
                    >
                      {connector?.name || agent.primaryConnector}
                    </span>
                    <span className="text-slate-500">{agent.department}</span>
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-300 bg-[#070b15] rounded-lg px-2 py-1 truncate border border-slate-800/90">
                    {agent.currentTask}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Selected Agent Inspector & Office Comms Feed */}
        <div className="xl:col-span-4 space-y-4">
          {selectedAgent && (
            <div className="premium-card rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: selectedAgent.color }} />
                    {selectedAgent.name} — {selectedAgent.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">{selectedAgent.department} Department</p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleUpdateAgent(selectedAgent, { enabled: !selectedAgent.enabled })}
                    title={selectedAgent.enabled ? 'Pause agent' : 'Activate agent'}
                    className={`p-1.5 rounded-lg border text-xs transition ${
                      selectedAgent.enabled
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  {selectedAgent.id !== 'orchestrator' && (
                    <button
                      onClick={() => handleRemoveAgent(selectedAgent.id)}
                      title="Remove agent from office"
                      className="p-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Primary AI App</label>
                  <select
                    value={selectedAgent.primaryConnector}
                    onChange={(e) => handleUpdateAgent(selectedAgent, { primaryConnector: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white"
                  >
                    {state.connectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Failover Backup</label>
                  <select
                    value={selectedAgent.fallbackConnector}
                    onChange={(e) => handleUpdateAgent(selectedAgent, { fallbackConnector: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white"
                  >
                    {state.connectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="text-xs">
                <label className="text-slate-400 block mb-1">Role Specialty</label>
                <select
                  value={selectedAgent.roleKey}
                  onChange={(e) => handleUpdateAgent(selectedAgent, { roleKey: e.target.value })}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-white"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-xs text-slate-300 bg-slate-900/90 rounded-xl p-2.5 border border-slate-800">
                {selectedAgent.systemPrompt}
              </p>

              <button
                onClick={() => onCommandAgent(`@${selectedAgent.name}`)}
                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Activity className="w-3.5 h-3.5" /> Give Direct Command to @{selectedAgent.name}
              </button>
            </div>
          )}

          {/* Live Office Communication Feed */}
          <div className="premium-card rounded-2xl p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2.5">
              <MessageSquare className="w-3.5 h-3.5 text-pink-400" /> Office Inter-Agent Comms
            </h4>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {officeChat.map((line, i) => (
                <div
                  key={i}
                  className="text-xs text-slate-300 bg-slate-900/85 rounded-lg px-3 py-2 border border-slate-800/90"
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Add Agent Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddAgent}
            className="premium-card rounded-2xl p-5 w-full max-w-md space-y-3 border border-slate-700 tab-enter"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" /> Add New Office Agent
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Agent Name</label>
                <input
                  required
                  value={newAgent.name}
                  onChange={(e) => setNewAgent({ ...newAgent, name: e.target.value })}
                  placeholder="e.g. Nova"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Department</label>
                <input
                  value={newAgent.department}
                  onChange={(e) => setNewAgent({ ...newAgent, department: e.target.value })}
                  placeholder="e.g. Finance, QA, Legal"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="text-slate-400 block mb-1">Job Title</label>
              <input
                value={newAgent.title}
                onChange={(e) => setNewAgent({ ...newAgent, title: e.target.value })}
                placeholder="e.g. AI Data & Analytics Specialist"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Role Specialty</label>
                <select
                  value={newAgent.roleKey}
                  onChange={(e) => setNewAgent({ ...newAgent, roleKey: e.target.value })}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-white"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Desk Accent Color</label>
                <input
                  type="color"
                  value={newAgent.color}
                  onChange={(e) => setNewAgent({ ...newAgent, color: e.target.value })}
                  className="w-full h-9 rounded-lg bg-slate-900 border border-slate-700 p-1 cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Primary Connector</label>
                <select
                  value={newAgent.primaryConnector}
                  onChange={(e) => setNewAgent({ ...newAgent, primaryConnector: e.target.value })}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-white"
                >
                  {state.connectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Backup Connector</label>
                <select
                  value={newAgent.fallbackConnector}
                  onChange={(e) => setNewAgent({ ...newAgent, fallbackConnector: e.target.value })}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-white"
                >
                  {state.connectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="text-slate-400 block mb-1">Role Instructions</label>
              <textarea
                rows={2}
                value={newAgent.systemPrompt}
                onChange={(e) => setNewAgent({ ...newAgent, systemPrompt: e.target.value })}
                placeholder="What should this agent focus on?"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3.5 py-2 rounded-lg text-xs text-slate-300 bg-slate-800 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500"
              >
                Hire & Place in Office
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
