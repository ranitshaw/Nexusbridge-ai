import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cable,
  HelpCircle,
  Play,
  Plus,
  Power,
  Save,
  Trash2,
  Unlink,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../api';
import { AppState, WorkflowEdge, WorkflowNode } from '../types';

interface Props {
  state: AppState;
  onStateUpdated: (next: AppState) => void;
}

const NODE_W = 208;
const NODE_H = 84;

export const WorkflowCanvas: React.FC<Props> = ({ state, onStateUpdated }) => {
  const [nodes, setNodes] = useState<WorkflowNode[]>(state.workflow.nodes);
  const [edges, setEdges] = useState<WorkflowEdge[]>(state.workflow.edges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [linkingFromId, setLinkingFromId] = useState<string | null>(null);
  const [newEdgeLabel, setNewEdgeLabel] = useState('Handoff');
  const [simulatingFlow, setSimulatingFlow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [zoom, setZoom] = useState(1);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ nodeId: string; offsetX: number; offsetY: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingPosRef = useRef<{ id: string; x: number; y: number } | null>(null);

  useEffect(() => {
    setNodes(state.workflow.nodes);
    setEdges(state.workflow.edges);
    setDirty(false);
  }, [state.workflow.nodes, state.workflow.edges]);

  const handlePointerDownNode = useCallback(
    (e: React.PointerEvent, node: WorkflowNode) => {
      e.stopPropagation();

      if (linkingFromId) {
        if (linkingFromId !== node.id) {
          const exists = edges.some((ed) => ed.source === linkingFromId && ed.target === node.id);
          if (!exists) {
            setEdges((prev) => [
              ...prev,
              {
                id: `e-${Date.now()}`,
                source: linkingFromId,
                target: node.id,
                label: newEdgeLabel.trim() || 'Bridge',
                active: true,
              },
            ]);
            setDirty(true);
          }
        }
        setLinkingFromId(null);
        return;
      }

      setSelectedNodeId(node.id);
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      dragRef.current = {
        nodeId: node.id,
        offsetX: (e.clientX - rect.left) / zoom - node.x,
        offsetY: (e.clientY - rect.top) / zoom - node.y,
      };
    },
    [edges, linkingFromId, newEdgeLabel, zoom]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragRef.current || !canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();
      const maxW = rect.width / zoom - NODE_W - 14;
      const maxH = rect.height / zoom - NODE_H - 14;
      const x = Math.max(14, Math.min(maxW, (e.clientX - rect.left) / zoom - dragRef.current.offsetX));
      const y = Math.max(14, Math.min(maxH, (e.clientY - rect.top) / zoom - dragRef.current.offsetY));

      pendingPosRef.current = { id: dragRef.current.nodeId, x: Math.round(x), y: Math.round(y) };

      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const nextPos = pendingPosRef.current;
          if (!nextPos) return;
          setNodes((prev) =>
            prev.map((n) => (n.id === nextPos.id ? { ...n, x: nextPos.x, y: nextPos.y } : n))
          );
          setDirty(true);
        });
      }
    },
    [zoom]
  );

  const handlePointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  async function toggleNodeEnabled(nodeId: string) {
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const nextNodes = nodes.map((n) => (n.id === nodeId ? { ...n, enabled: !n.enabled } : n));
    setNodes(nextNodes);
    setDirty(true);

    if (target.connectorId && target.type === 'connector') {
      const updated = await api.updateConnector(target.connectorId, { connected: !target.enabled });
      onStateUpdated(updated);
    }
  }

  function toggleEdgeActive(edgeId: string) {
    setEdges((prev) => prev.map((ed) => (ed.id === edgeId ? { ...ed, active: !ed.active } : ed)));
    setDirty(true);
  }

  function deleteEdge(edgeId: string) {
    setEdges((prev) => prev.filter((ed) => ed.id !== edgeId));
    setDirty(true);
  }

  function addCustomBridgeNode() {
    const id = `n-custom-${Date.now()}`;
    setNodes((prev) => [
      ...prev,
      {
        id,
        type: 'connector',
        label: 'Custom MCP / Webhook',
        subtitle: 'Dynamic Bridge Node',
        x: 320,
        y: 350,
        connectorId: 'antigravity',
        enabled: true,
      },
    ]);
    setSelectedNodeId(id);
    setDirty(true);
  }

  function deleteSelectedNode() {
    if (!selectedNodeId) return;
    const target = nodes.find((n) => n.id === selectedNodeId);
    if (!target || target.type === 'trigger' || target.type === 'router') return;
    setNodes((prev) => prev.filter((n) => n.id !== selectedNodeId));
    setEdges((prev) => prev.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId));
    setSelectedNodeId(null);
    setDirty(true);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const next = await api.saveWorkflow(nodes, edges);
      onStateUpdated(next);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  }

  function runFlowAnimation() {
    setSimulatingFlow(false);
    requestAnimationFrame(() => {
      setSimulatingFlow(true);
      setTimeout(() => setSimulatingFlow(false), 3600);
    });
  }

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;

  return (
    <div className="space-y-4 tab-enter">
      {/* Toolbar */}
      <div className="premium-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Cable className="w-5 h-5 text-indigo-400" />
            n8n-Style AI Connector & Failover Diagram
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Drag nodes smoothly at 60fps, click the right port dot (or <strong className="text-slate-200">Connect Wire</strong>) to link apps, or click × on any wire to disconnect.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5">
            <button
              onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.1).toFixed(2)))}
              className="p-1.5 text-slate-400 hover:text-white"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono text-slate-300">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom((z) => Math.min(1.2, +(z + 0.1).toFixed(2)))}
              className="p-1.5 text-slate-400 hover:text-white"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <input
            type="text"
            value={newEdgeLabel}
            onChange={(e) => setNewEdgeLabel(e.target.value)}
            placeholder="Wire label"
            className="w-28 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
          />
          <button
            onClick={addCustomBridgeNode}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add Node
          </button>
          <button
            onClick={runFlowAnimation}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition"
          >
            <Play className="w-3.5 h-3.5" /> Test Flow Pulse
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              dirty
                ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                : 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : dirty ? 'Save Diagram*' : 'Saved'}
          </button>
        </div>
      </div>

      {linkingFromId && (
        <div className="rounded-xl bg-indigo-500/15 border border-indigo-400/35 px-4 py-2.5 text-xs text-indigo-200 flex items-center justify-between">
          <span>
            Wire linking active: click any target node to connect from{' '}
            <strong>{nodes.find((n) => n.id === linkingFromId)?.label}</strong>.
          </span>
          <button
            onClick={() => setLinkingFromId(null)}
            className="px-2.5 py-1 rounded bg-slate-900 text-slate-300 hover:text-white"
          >
            Cancel
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Interactive Canvas */}
        <div
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onClick={() => setSelectedNodeId(null)}
          className="xl:col-span-9 relative h-[540px] rounded-2xl premium-card grid-bg overflow-hidden select-none"
        >
          <div
            className="absolute inset-0 origin-top-left"
            style={{ transform: `scale(${zoom})`, width: `${100 / zoom}%`, height: `${100 / zoom}%` }}
          >
            {/* SVG Bezier Wires */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              <defs>
                <marker id="arrowActive" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                  <path d="M0,0 L7,3.5 L0,7 Z" fill="#818cf8" />
                </marker>
                <marker id="arrowMuted" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                  <path d="M0,0 L7,3.5 L0,7 Z" fill="#475569" />
                </marker>
              </defs>
              {edges.map((edge) => {
                const src = nodes.find((n) => n.id === edge.source);
                const dst = nodes.find((n) => n.id === edge.target);
                if (!src || !dst) return null;

                const x1 = src.x + NODE_W;
                const y1 = src.y + NODE_H / 2;
                const x2 = dst.x;
                const y2 = dst.y + NODE_H / 2;
                const dx = Math.max(54, Math.abs(x2 - x1) * 0.48);
                const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
                const isFlowing = edge.active && src.enabled && dst.enabled;

                return (
                  <g key={edge.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={isFlowing ? (simulatingFlow ? '#34d399' : '#6366f1') : '#334155'}
                      strokeWidth={isFlowing ? 2.2 : 1.6}
                      markerEnd={isFlowing ? 'url(#arrowActive)' : 'url(#arrowMuted)'}
                      opacity={isFlowing ? 0.85 : 0.4}
                    />
                    {simulatingFlow && isFlowing && (
                      <circle r="4.5" fill="#34d399">
                        <animateMotion dur="1.15s" repeatCount="3" path={d} />
                      </circle>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Edge Label & Disconnect Pills */}
            {edges.map((edge) => {
              const src = nodes.find((n) => n.id === edge.source);
              const dst = nodes.find((n) => n.id === edge.target);
              if (!src || !dst) return null;
              const mx = (src.x + NODE_W + dst.x) / 2;
              const my = (src.y + dst.y + NODE_H) / 2;

              return (
                <div
                  key={`pill-${edge.id}`}
                  style={{ transform: `translate3d(${mx}px, ${my}px, 0) translate(-50%, -50%)` }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-0 left-0 z-10 flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#090e1b] border border-slate-700/90 text-[10px]"
                >
                  <button
                    onClick={() => toggleEdgeActive(edge.id)}
                    className={edge.active ? 'text-indigo-300 font-medium' : 'text-slate-500 line-through'}
                    title="Click to mute/unmute wire"
                  >
                    {edge.label}
                  </button>
                  <button
                    onClick={() => deleteEdge(edge.id)}
                    className="text-slate-500 hover:text-rose-400 pl-0.5"
                    title="Disconnect wire"
                  >
                    ×
                  </button>
                </div>
              );
            })}

            {/* GPU-accelerated Draggable Nodes */}
            {nodes.map((node) => {
              const connector = state.connectors.find((c) => c.id === node.connectorId);
              const accentColor = connector?.color || (node.type === 'trigger' ? '#10b981' : '#8b5cf6');
              const isSelected = selectedNodeId === node.id;
              const isLinkOrigin = linkingFromId === node.id;

              return (
                <div
                  key={node.id}
                  onPointerDown={(e) => handlePointerDownNode(e, node)}
                  style={{
                    transform: `translate3d(${node.x}px, ${node.y}px, 0)`,
                    width: NODE_W,
                    height: NODE_H,
                    borderColor: isLinkOrigin
                      ? '#34d399'
                      : isSelected
                      ? '#818cf8'
                      : node.enabled
                      ? `${accentColor}66`
                      : 'rgba(51,65,85,0.65)',
                    willChange: 'transform',
                  }}
                  className={`absolute top-0 left-0 z-20 rounded-xl border bg-[#0e1629] p-3 cursor-grab active:cursor-grabbing shadow-lg overflow-visible ${
                    node.enabled ? 'opacity-100' : 'opacity-45'
                  }`}
                >
                  {/* Top accent bar */}
                  <div
                    className="absolute top-0 left-3 right-3 h-[2px] rounded-full"
                    style={{ backgroundColor: accentColor }}
                  />

                  {/* Input Port */}
                  <span
                    className="absolute -left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-[#060913]"
                    style={{ backgroundColor: accentColor }}
                  />

                  {/* Output Port (click to start wire) */}
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setLinkingFromId(node.id);
                    }}
                    title="Click to wire from this node"
                    className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-[#060913] hover:scale-125 transition-transform cursor-crosshair"
                    style={{ backgroundColor: accentColor }}
                  />

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accentColor }} />
                        <p className="text-xs font-bold text-white truncate">{node.label}</p>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{node.subtitle}</p>
                    </div>
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleNodeEnabled(node.id);
                      }}
                      title={node.enabled ? 'Disconnect node' : 'Connect node'}
                      className={`p-1 rounded-md transition ${
                        node.enabled ? 'text-emerald-400 hover:bg-emerald-500/15' : 'text-slate-500 hover:bg-slate-800'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {connector && (
                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                      <span>
                        Quota: {connector.limit - connector.used}/{connector.limit} left
                      </span>
                      <span
                        className={
                          connector.used >= connector.limit ? 'text-rose-400 font-semibold' : 'text-emerald-400'
                        }
                      >
                        {connector.used >= connector.limit ? 'FAILOVER' : 'READY'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Node Inspector Side Panel */}
        <div className="xl:col-span-3 premium-card rounded-2xl p-4 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            Node & Wire Inspector
          </h3>

          {selectedNode ? (
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Node Label</label>
                <input
                  value={selectedNode.label}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNodes((prev) => prev.map((n) => (n.id === selectedNode.id ? { ...n, label: val } : n)));
                    setDirty(true);
                  }}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Role / Subtitle</label>
                <input
                  value={selectedNode.subtitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNodes((prev) => prev.map((n) => (n.id === selectedNode.id ? { ...n, subtitle: val } : n)));
                    setDirty(true);
                  }}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Bound AI Connector</label>
                <select
                  value={selectedNode.connectorId || ''}
                  onChange={(e) => {
                    const val = e.target.value || null;
                    setNodes((prev) =>
                      prev.map((n) => (n.id === selectedNode.id ? { ...n, connectorId: val } : n))
                    );
                    setDirty(true);
                  }}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                >
                  <option value="">None (Router / I/O)</option>
                  {state.connectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.model})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  onClick={() => setLinkingFromId(selectedNode.id)}
                  className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium flex items-center justify-center gap-1.5 transition"
                >
                  <Cable className="w-3.5 h-3.5" /> Connect Wire From Node
                </button>
                <button
                  onClick={() => toggleNodeEnabled(selectedNode.id)}
                  className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium flex items-center justify-center gap-1.5 transition"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  {selectedNode.enabled ? 'Disconnect Node' : 'Reconnect Node'}
                </button>
                {selectedNode.type !== 'trigger' && selectedNode.type !== 'router' && (
                  <button
                    onClick={deleteSelectedNode}
                    className="w-full py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-medium flex items-center justify-center gap-1.5 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove Node
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400 space-y-3">
              <p>Click any node on the canvas to configure its AI model, wire connections, or toggle it offline.</p>
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-1.5">
                <p className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-indigo-400" /> Quick Diagram Tips
                </p>
                <p>• Drag cards anywhere on the dot grid.</p>
                <p>• Click a node's right-edge dot, then click another node to wire them.</p>
                <p>• Click <strong className="text-slate-200">×</strong> on any wire badge to disconnect.</p>
              </div>
              <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-1">
                <p className="font-semibold text-slate-300">Active Wires: {edges.filter((e) => e.active).length}</p>
                <p>Nodes Online: {nodes.filter((n) => n.enabled).length} / {nodes.length}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
