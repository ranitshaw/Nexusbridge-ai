export interface Connector {
  id: string;
  name: string;
  provider: string;
  model: string;
  color: string;
  accent: string;
  connected: boolean;
  accountLabel: string;
  tier: string;
  preferLive: boolean;
  hasApiKey: boolean;
  apiKeyMasked: string;
  used: number;
  limit: number;
  tokensUsed: number;
  tokensLimit: number;
  costPerStep: number;
  resetIn: string;
  avgLatencyMs: number;
  strengths: string[];
  features: string[];
  roleScore: Record<string, number>;
}

export interface OfficeAgent {
  id: string;
  name: string;
  title: string;
  department: string;
  roleKey: string;
  primaryConnector: string;
  fallbackConnector: string;
  color: string;
  x: number;
  y: number;
  status: 'idle' | 'working' | 'handoff' | 'blocked';
  currentTask: string;
  systemPrompt: string;
  enabled: boolean;
}

export interface WorkflowNode {
  id: string;
  type: 'trigger' | 'router' | 'connector' | 'output';
  label: string;
  subtitle: string;
  x: number;
  y: number;
  connectorId: string | null;
  enabled: boolean;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  active: boolean;
}

export interface McpServer {
  id: string;
  name: string;
  transport: string;
  endpoint: string;
  status: string;
  enabled: boolean;
  tools: string[];
  boundAgent: string;
}

export interface WebsiteConnection {
  id: string;
  name: string;
  url: string;
  accountEmail: string;
  authType: string;
  connected: boolean;
  boundConnector: string;
  lastChecked: string;
  latencyMs: number | null;
}

export interface HandoffRecord {
  id: string;
  timestamp: string;
  runId: string;
  fromConnector: string;
  toConnector: string;
  role: string;
  reason: string;
  mode: 'continue' | 'fresh';
  preservedWork: string;
  outcome: string;
}

export interface RunStep {
  id: string;
  agentId: string;
  agentName: string;
  role: string;
  plannedConnector: string;
  actualConnector: string;
  failoverTriggered: boolean;
  handoffId?: string | null;
  mode?: string;
  tokensUsed: number;
  status: string;
  summary: string;
}

export interface RunRecord {
  id: string;
  timestamp: string;
  prompt: string;
  target: string;
  continuationMode: 'continue' | 'fresh';
  status: string;
  failoversCount: number;
  steps: RunStep[];
}

export interface PlanStep {
  id: string;
  agentId: string;
  agentName: string;
  role: string;
  suggestedConnector: string;
  selectedConnector: string;
  reason: string;
  subPrompt: string;
}

export interface AssistantPlan {
  assistantSummary: string;
  crossAppDetected: boolean;
  continuationMode: 'continue' | 'fresh';
  suggestions: string[];
  steps: PlanStep[];
}

export interface AppState {
  settings: {
    assistantMode: 'autopilot' | 'copilot';
    defaultContinuationMode: 'continue' | 'fresh';
    autoFailover: boolean;
    officeTheme: string;
  };
  connectors: Connector[];
  agents: OfficeAgent[];
  workflow: {
    nodes: WorkflowNode[];
    edges: WorkflowEdge[];
  };
  integrations: {
    mcpServers: McpServer[];
    websites: WebsiteConnection[];
  };
  handoffs: HandoffRecord[];
  runs: RunRecord[];
}
