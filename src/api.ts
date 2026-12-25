import { AppState, AssistantPlan, OfficeAgent, RunRecord, WorkflowEdge, WorkflowNode } from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

export const api = {
  getState: () => request<AppState>('/api/state'),
  resetState: () => request<AppState>('/api/state/reset', { method: 'POST' }),
  updateSettings: (body: Partial<AppState['settings']>) =>
    request<AppState>('/api/settings', { method: 'PATCH', body: JSON.stringify(body) }),
  updateConnector: (id: string, body: Record<string, unknown>) =>
    request<AppState>(`/api/connectors/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  addAgent: (body: Partial<OfficeAgent>) =>
    request<AppState>('/api/agents', { method: 'POST', body: JSON.stringify(body) }),
  updateAgent: (id: string, body: Partial<OfficeAgent>) =>
    request<AppState>(`/api/agents/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteAgent: (id: string) =>
    request<AppState>(`/api/agents/${id}`, { method: 'DELETE' }),
  saveWorkflow: (nodes: WorkflowNode[], edges: WorkflowEdge[]) =>
    request<AppState>('/api/workflow', { method: 'PUT', body: JSON.stringify({ nodes, edges }) }),
  addMcpServer: (body: Record<string, unknown>) =>
    request<AppState>('/api/integrations/mcp', { method: 'POST', body: JSON.stringify(body) }),
  updateMcpServer: (id: string, body: Record<string, unknown>) =>
    request<AppState>(`/api/integrations/mcp/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteMcpServer: (id: string) =>
    request<AppState>(`/api/integrations/mcp/${id}`, { method: 'DELETE' }),
  addWebsite: (body: Record<string, unknown>) =>
    request<AppState>('/api/integrations/websites', { method: 'POST', body: JSON.stringify(body) }),
  updateWebsite: (id: string, body: Record<string, unknown>) =>
    request<AppState>(`/api/integrations/websites/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  probeWebsite: (id: string) =>
    request<AppState>(`/api/integrations/websites/${id}/probe`, { method: 'POST' }),
  deleteWebsite: (id: string) =>
    request<AppState>(`/api/integrations/websites/${id}`, { method: 'DELETE' }),
  planTask: (body: { prompt: string; target: string; continuationMode: 'continue' | 'fresh' }) =>
    request<AssistantPlan>('/api/assistant/plan', { method: 'POST', body: JSON.stringify(body) }),
  executeRun: (body: {
    prompt: string;
    target: string;
    steps: AssistantPlan['steps'];
    continuationMode: 'continue' | 'fresh';
    simulateFailoverOnStepIndex?: number | null;
  }) =>
    request<{ run: RunRecord; state: AppState }>('/api/runs/execute', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
