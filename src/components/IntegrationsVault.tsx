import React, { useState } from 'react';
import {
  CheckCircle2,
  Globe,
  KeyRound,
  Plus,
  Power,
  Radar,
  Server,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { AppState } from '../types';

interface Props {
  state: AppState;
  onStateUpdated: (next: AppState) => void;
}

export const IntegrationsVault: React.FC<Props> = ({ state, onStateUpdated }) => {
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [mcpForm, setMcpForm] = useState({
    name: '',
    transport: 'sse',
    endpoint: '',
    tools: 'search, execute',
    boundAgent: 'antigravity',
  });
  const [webForm, setWebForm] = useState({
    name: '',
    url: '',
    accountEmail: '',
    authType: 'Session / OAuth',
    boundConnector: 'chatgpt',
  });
  const [probingId, setProbingId] = useState<string | null>(null);

  async function saveApiKey(connectorId: string) {
    const val = keyDrafts[connectorId]?.trim();
    if (!val) return;
    const next = await api.updateConnector(connectorId, { apiKey: val, preferLive: true });
    onStateUpdated(next);
    setKeyDrafts((prev) => ({ ...prev, [connectorId]: '' }));
  }

  async function clearApiKey(connectorId: string) {
    const next = await api.updateConnector(connectorId, { clearApiKey: true });
    onStateUpdated(next);
  }

  async function toggleLiveMode(connectorId: string, current: boolean) {
    const next = await api.updateConnector(connectorId, { preferLive: !current });
    onStateUpdated(next);
  }

  async function handleAddMcp(e: React.FormEvent) {
    e.preventDefault();
    if (!mcpForm.name.trim() || !mcpForm.endpoint.trim()) return;
    const next = await api.addMcpServer(mcpForm);
    onStateUpdated(next);
    setMcpForm({ name: '', transport: 'sse', endpoint: '', tools: 'search, execute', boundAgent: 'antigravity' });
  }

  async function handleAddWebsite(e: React.FormEvent) {
    e.preventDefault();
    if (!webForm.name.trim() || !webForm.url.trim()) return;
    const next = await api.addWebsite(webForm);
    onStateUpdated(next);
    setWebForm({ name: '', url: '', accountEmail: '', authType: 'Session / OAuth', boundConnector: 'chatgpt' });
  }

  async function handleProbeWebsite(id: string) {
    setProbingId(id);
    try {
      const next = await api.probeWebsite(id);
      onStateUpdated(next);
    } finally {
      setProbingId(null);
    }
  }

  return (
    <div className="space-y-6 tab-enter">
      {/* Section 1: AI Accounts & API Keys */}
      <div className="premium-card rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-amber-400" />
            AI Account Connections & API Keys
          </h2>
          <p className="text-xs text-slate-400">
            Keys are stored locally on your machine (`server/data/store.json`) and masked in the UI. Leave blank to run in zero-cost Bridge Simulation mode, or paste real keys for Live API execution.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.connectors.map((c) => (
            <div key={c.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    {c.name} <span className="text-xs font-normal text-slate-400">({c.provider})</span>
                  </h3>
                  <p className="text-xs text-slate-400">Account: {c.accountLabel} • Model: {c.model}</p>
                </div>
                {c.hasApiKey ? (
                  <button
                    onClick={() => toggleLiveMode(c.id, c.preferLive)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                      c.preferLive
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {c.preferLive ? 'Live API Active' : 'Bridge Mode'}
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg text-[11px] bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    Bridge Mode
                  </span>
                )}
              </div>

              {c.hasApiKey && (
                <div className="flex items-center justify-between text-xs bg-slate-950 rounded-lg px-3 py-2 border border-slate-800">
                  <span className="font-mono text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Saved: {c.apiKeyMasked}
                  </span>
                  <button onClick={() => clearApiKey(c.id)} className="text-rose-400 hover:text-rose-300 text-[11px]">
                    Remove Key
                  </button>
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="password"
                  value={keyDrafts[c.id] || ''}
                  onChange={(e) => setKeyDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  placeholder={`Paste ${c.name} API key (optional)...`}
                  className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder-slate-500"
                />
                <button
                  onClick={() => saveApiKey(c.id)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                >
                  Save Key
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: MCP Servers & Websites */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* MCP Servers */}
        <div className="premium-card rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-violet-400" />
              MCP Servers (Model Context Protocol)
            </h3>
            <p className="text-xs text-slate-400">
              Attach local stdio or remote SSE/HTTP MCP servers so any connected AI agent can invoke their tools.
            </p>
          </div>

          <div className="space-y-2.5">
            {state.integrations.mcpServers.map((mcp) => (
              <div key={mcp.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-white">{mcp.name}</p>
                    <p className="text-[11px] font-mono text-slate-400 truncate max-w-xs">
                      [{mcp.transport}] {mcp.endpoint}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={async () =>
                        onStateUpdated(await api.updateMcpServer(mcp.id, { enabled: !mcp.enabled }))
                      }
                      className={`p-1.5 rounded-lg border ${
                        mcp.enabled
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={async () => onStateUpdated(await api.deleteMcpServer(mcp.id))}
                      className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {mcp.tools.map((t) => (
                    <span key={t} className="text-[10px] px-2 py-0.5 rounded bg-slate-950 text-violet-300 border border-slate-800">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddMcp} className="pt-2 border-t border-slate-800 space-y-2 text-xs">
            <p className="font-medium text-slate-300">Add MCP Server</p>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={mcpForm.name}
                onChange={(e) => setMcpForm({ ...mcpForm, name: e.target.value })}
                placeholder="Server name"
                className="col-span-2 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-white"
              />
              <select
                value={mcpForm.transport}
                onChange={(e) => setMcpForm({ ...mcpForm, transport: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-white"
              >
                <option value="sse">SSE</option>
                <option value="http">HTTP</option>
                <option value="stdio">STDIO</option>
              </select>
            </div>
            <input
              value={mcpForm.endpoint}
              onChange={(e) => setMcpForm({ ...mcpForm, endpoint: e.target.value })}
              placeholder="Endpoint URL or command (e.g. npx @mcp/server)"
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-white"
            />
            <div className="flex gap-2">
              <input
                value={mcpForm.tools}
                onChange={(e) => setMcpForm({ ...mcpForm, tools: e.target.value })}
                placeholder="Tools (comma-separated)"
                className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add MCP
              </button>
            </div>
          </form>
        </div>

        {/* Websites & User Accounts */}
        <div className="premium-card rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" />
              Connected Websites & User Accounts
            </h3>
            <p className="text-xs text-slate-400">
              Bind web portals and user accounts to your AI connectors and probe live HTTP reachability.
            </p>
          </div>

          <div className="space-y-2.5">
            {state.integrations.websites.map((site) => (
              <div key={site.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{site.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {site.url} • {site.accountEmail}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleProbeWebsite(site.id)}
                      disabled={probingId === site.id}
                      title="Test live reachability"
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 flex items-center gap-1"
                    >
                      <Radar className="w-3 h-3" /> {probingId === site.id ? '...' : 'Test'}
                    </button>
                    <button
                      onClick={async () =>
                        onStateUpdated(await api.updateWebsite(site.id, { connected: !site.connected }))
                      }
                      className={`p-1.5 rounded-lg border ${
                        site.connected
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={async () => onStateUpdated(await api.deleteWebsite(site.id))}
                      className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    Auth: {site.authType} • Bridge: <strong className="text-slate-200">{site.boundConnector}</strong>
                  </span>
                  <span className={site.connected ? 'text-emerald-400' : 'text-slate-500'}>{site.lastChecked}</span>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddWebsite} className="pt-2 border-t border-slate-800 space-y-2 text-xs">
            <p className="font-medium text-slate-300">Connect Website or Account</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={webForm.name}
                onChange={(e) => setWebForm({ ...webForm, name: e.target.value })}
                placeholder="Site name (e.g. Linear)"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-white"
              />
              <input
                value={webForm.url}
                onChange={(e) => setWebForm({ ...webForm, url: e.target.value })}
                placeholder="https://linear.app"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-white"
              />
            </div>
            <div className="flex gap-2">
              <input
                value={webForm.accountEmail}
                onChange={(e) => setWebForm({ ...webForm, accountEmail: e.target.value })}
                placeholder="Account email / handle"
                className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-white"
              />
              <select
                value={webForm.boundConnector}
                onChange={(e) => setWebForm({ ...webForm, boundConnector: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-white"
              >
                {state.connectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Site
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
