import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  Cable,
  KeyRound,
  LayoutDashboard,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import { api } from './api';
import { CommandCenter } from './components/CommandCenter';
import { DashboardView } from './components/DashboardView';
import { GuideModal } from './components/GuideModal';
import { IntegrationsVault } from './components/IntegrationsVault';
import { NexusLogo } from './components/NexusLogo';
import { OfficeStudio } from './components/OfficeStudio';
import { WorkflowCanvas } from './components/WorkflowCanvas';
import { AppState, Connector } from './types';

type Tab = 'dashboard' | 'command' | 'workflow' | 'office' | 'vault';

export function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [commandTarget, setCommandTarget] = useState<string>('@team');
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [liveLogs, setLiveLogs] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(
    () => localStorage.getItem('nexusbridge_seen_guide') !== '1'
  );

  function closeGuide() {
    localStorage.setItem('nexusbridge_seen_guide', '1');
    setGuideOpen(false);
  }

  function pushLog(msg: string) {
    const time = new Date().toLocaleTimeString([], { hour12: false });
    setLiveLogs((prev) => [`[${time}] ${msg}`, ...prev].slice(0, 40));
  }

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function refreshState() {
    const data = await api.getState();
    setState(data);
    setLoading(false);
  }

  useEffect(() => {
    refreshState();

    const es = new EventSource('/api/events');
    es.addEventListener('connected', () => pushLog('Connected to NexusBridge SSE stream.'));
    es.addEventListener('run:started', (ev) => {
      const d = JSON.parse(ev.data);
      pushLog(`Run started (${d.target}) across ${d.stepCount} step(s).`);
    });
    es.addEventListener('step:started', (ev) => {
      const d = JSON.parse(ev.data);
      pushLog(`Step #${d.stepIndex + 1} running: ${d.role} on ${d.connectorId}...`);
    });
    es.addEventListener('failover:triggered', (ev) => {
      const d = JSON.parse(ev.data);
      const msg = `FAILOVER SAVED WORK: ${d.handoff.fromConnector} → ${d.handoff.toConnector} (${d.handoff.mode})`;
      pushLog(msg);
      showToast(msg);
    });
    es.addEventListener('step:completed', (ev) => {
      const d = JSON.parse(ev.data);
      pushLog(`Step #${d.stepIndex + 1} finished on ${d.step.actualConnector} (${d.step.tokensUsed} tokens).`);
    });
    es.addEventListener('run:completed', () => {
      pushLog('Orchestration pipeline completed cleanly.');
      refreshState();
    });

    return () => es.close();
  }, []);

  async function handleToggleConnector(c: Connector) {
    const next = await api.updateConnector(c.id, { connected: !c.connected });
    setState(next);
  }

  async function handleExhaustConnector(id: string) {
    const next = await api.updateConnector(id, { action: 'exhaust' });
    setState(next);
    showToast(`${id.toUpperCase()} set to 100% usage limit — next run will auto-failover!`);
  }

  async function handleResetQuota(id: string) {
    const next = await api.updateConnector(id, { action: 'resetQuota' });
    setState(next);
    showToast(`${id.toUpperCase()} quota refilled.`);
  }

  async function handleResetAll() {
    const next = await api.resetState();
    setState(next);
    showToast('Workspace reset to default bridge state.');
  }

  if (loading || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060913] text-slate-300 text-sm">
        Connecting to NexusBridge AI backend...
      </div>
    );
  }

  const navItems: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard & Limits', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'command', label: 'Command & Assistant', icon: <Terminal className="w-4 h-4" /> },
    { id: 'workflow', label: 'n8n Bridge Diagram', icon: <Cable className="w-4 h-4" /> },
    { id: 'office', label: 'AI Office Studio', icon: <Building2 className="w-4 h-4" /> },
    { id: 'vault', label: 'Accounts, MCP & Keys', icon: <KeyRound className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen text-slate-100 flex flex-col">
      {/* Top Navigation Bar (no heavy backdrop-blur for crisp scrolling) */}
      <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-[#060913]/95">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <NexusLogo size={38} showWordmark />

          <nav className="flex flex-wrap items-center gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  tab === item.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/90 hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setGuideOpen(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium text-indigo-200 hover:text-white bg-indigo-500/15 border border-indigo-400/30 hover:bg-indigo-500/25 flex items-center gap-1.5 transition"
            >
              <BookOpen className="w-3.5 h-3.5" /> User Guide
            </button>
            <button
              onClick={handleResetAll}
              title="Reset demo state"
              className="px-2.5 py-1.5 rounded-xl text-xs text-slate-400 hover:text-white bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#11182c] border border-amber-400/45 text-amber-200 text-xs font-medium shadow-2xl tab-enter">
          {toast}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {tab === 'dashboard' && (
          <DashboardView
            state={state}
            onToggleConnector={handleToggleConnector}
            onExhaustConnector={handleExhaustConnector}
            onResetQuota={handleResetQuota}
            onOpenVault={() => setTab('vault')}
            onOpenCommand={() => setTab('command')}
            onOpenWorkflow={() => setTab('workflow')}
            onOpenOffice={() => setTab('office')}
            onOpenGuide={() => setGuideOpen(true)}
          />
        )}
        {tab === 'command' && (
          <CommandCenter
            state={state}
            onStateUpdated={setState}
            liveLogs={liveLogs}
            initialTarget={commandTarget}
          />
        )}
        {tab === 'workflow' && <WorkflowCanvas state={state} onStateUpdated={setState} />}
        {tab === 'office' && (
          <OfficeStudio
            state={state}
            onStateUpdated={setState}
            onCommandAgent={(agentTarget) => {
              setCommandTarget(agentTarget);
              setTab('command');
            }}
          />
        )}
        {tab === 'vault' && <IntegrationsVault state={state} onStateUpdated={setState} />}
      </main>

      {/* Interactive New User Guide */}
      <GuideModal
        open={guideOpen}
        onClose={closeGuide}
        onNavigate={(nextTab) => setTab(nextTab)}
      />
    </div>
  );
}

export default App;
