export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  image?: string; // Base64 string
  file?: {
    name: string;
    type: string;
  };
  timestamp: Date;
  isThinking?: boolean;
}

export interface ChartData {
  time: string;
  value: number;
}

export interface AnalysisState {
  isAnalyzing: boolean;
  error: string | null;
}

export type UserRole = 'admin' | 'user';
export type UserStatus = 'pending' | 'active' | 'rejected';

export interface User {
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  password?: string;
  joinedAt: string;
}

export interface MarketTicker {
  symbol: string;
  price: string;
  changePercent: string;
}

export type NotificationType = 'info' | 'success' | 'warning' | 'error' | 'market';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
}

// ─── Multi-Agent System Types ─────────────────────────────────────────────────

export type AgentTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type AgentStatus = 'idle' | 'pending' | 'running' | 'complete' | 'error';

export type AgentModelTier = 'flash' | 'standard' | 'master';

export interface AgentDefinition {
  id: string;
  name: string;
  role: string;
  tier: AgentTier;
  icon: string;
  color: string;
  systemInstruction: string;
  outputKey: string;
  useSearch?: boolean;      // enables Google Search grounding
  modelTier?: AgentModelTier; // 'flash' (fast), 'standard', 'master' (most capable)
  isMaster?: boolean;       // visual badge — this agent has encyclopaedic knowledge
}

export interface AgentResult {
  agentId: string;
  agentName: string;
  tier: AgentTier;
  status: AgentStatus;
  output: string;
  startedAt?: Date;
  completedAt?: Date;
  error?: string;
}

export interface MultiAgentSession {
  id: string;
  status: 'idle' | 'running' | 'complete' | 'error';
  input: string;
  attachment?: { type: 'image' | 'text'; content: string; mimeType: string; fileName?: string };
  results: Record<string, AgentResult>;
  currentTier: AgentTier | null;
  startedAt?: Date;
  completedAt?: Date;
  finalVerdict?: string;
  knowledgeScripts: Record<string, string>; // agentId -> custom script injected as knowledge
}

export interface AgentKnowledge {
  agentId: string;
  script: string;
  uploadedAt: Date;
  fileName?: string;
}

export interface VideoKnowledge {
  id: string;
  fileName: string;
  rawTranscript: string;
  extractedKnowledge: string;
  applicableAgents: string[];
  uploadedAt: Date;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  targetPrice: number;
  label: string;
  condition: 'above' | 'below';
  autoLaunchAgents: boolean;
  triggered: boolean;
  createdAt: Date;
  triggeredAt?: Date;
}

export interface LivePrice {
  symbol: string;
  price: number;
  change24h?: number;
  source: 'binance' | 'forex' | 'gold' | 'manual';
  updatedAt: Date;
}

export type TradeOutcome = 'win' | 'loss' | 'breakeven' | 'running';
export type TradeDirection = 'BUY' | 'SELL';

export interface TradeEntry {
  id: string;
  symbol: string;
  direction: TradeDirection;
  entryPrice: number;
  stopLoss: number;
  tp1: number;
  tp2?: number;
  lotSize?: number;
  riskPercent?: number;
  rrRatio?: number;
  outcome: TradeOutcome;
  pnlPips?: number;
  pnlPercent?: number;
  agentVerdict?: string;       // raw apex_verdict output
  agentConviction?: string;    // e.g. "8/10"
  crtPhase?: string;           // C1/C2/C3 stage at entry
  session?: string;            // London/NY/Asian
  notes?: string;
  tags?: string[];
  openedAt: Date;
  closedAt?: Date;
}

export interface JournalStats {
  totalTrades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  avgRR: number;
  totalPnlPips: number;
  totalPnlPercent: number;
  bestTrade?: TradeEntry;
  worstTrade?: TradeEntry;
  currentStreak: number;
  streakType: 'win' | 'loss' | 'none';
}
