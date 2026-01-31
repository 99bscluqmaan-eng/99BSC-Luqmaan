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
  password?: string; // Stored locally for simulation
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