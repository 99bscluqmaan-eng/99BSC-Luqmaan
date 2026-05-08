import { TradeEntry, JournalStats } from '../types';

const JOURNAL_KEY = 'apex_trade_journal';

class TradeJournalService {
  private trades: TradeEntry[];

  constructor() {
    const saved = localStorage.getItem(JOURNAL_KEY);
    this.trades = saved ? JSON.parse(saved) : [];
  }

  private save() {
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(this.trades));
  }

  public addTrade(data: Omit<TradeEntry, 'id' | 'openedAt'>): TradeEntry {
    const trade: TradeEntry = {
      ...data,
      id: Date.now().toString(),
      openedAt: new Date(),
    };
    this.trades.unshift(trade);
    this.save();
    return trade;
  }

  public updateTrade(id: string, updates: Partial<TradeEntry>) {
    const idx = this.trades.findIndex(t => t.id === id);
    if (idx !== -1) {
      this.trades[idx] = { ...this.trades[idx], ...updates };
      this.save();
    }
  }

  public closeTrade(id: string, outcome: TradeEntry['outcome'], pnlPips?: number, pnlPercent?: number) {
    this.updateTrade(id, { outcome, pnlPips, pnlPercent, closedAt: new Date() });
  }

  public deleteTrade(id: string) {
    this.trades = this.trades.filter(t => t.id !== id);
    this.save();
  }

  public getTrades(): TradeEntry[] {
    return [...this.trades];
  }

  public getRunning(): TradeEntry[] {
    return this.trades.filter(t => t.outcome === 'running');
  }

  public getStats(): JournalStats {
    const closed = this.trades.filter(t => t.outcome !== 'running');
    const wins      = closed.filter(t => t.outcome === 'win');
    const losses    = closed.filter(t => t.outcome === 'loss');
    const breakevens = closed.filter(t => t.outcome === 'breakeven');

    const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;

    const rrTrades = closed.filter(t => t.rrRatio != null);
    const avgRR = rrTrades.length > 0
      ? rrTrades.reduce((s, t) => s + (t.rrRatio ?? 0), 0) / rrTrades.length
      : 0;

    const totalPnlPips    = closed.reduce((s, t) => s + (t.pnlPips ?? 0), 0);
    const totalPnlPercent = closed.reduce((s, t) => s + (t.pnlPercent ?? 0), 0);

    const bestTrade  = wins.length  > 0 ? wins.reduce((a, b) => (a.pnlPips ?? 0) > (b.pnlPips ?? 0) ? a : b)   : undefined;
    const worstTrade = losses.length > 0 ? losses.reduce((a, b) => (a.pnlPips ?? 0) < (b.pnlPips ?? 0) ? a : b) : undefined;

    // Current streak
    let streak = 0;
    let streakType: 'win' | 'loss' | 'none' = 'none';
    for (const t of closed) {
      if (t.outcome === 'win') {
        if (streakType === 'win' || streakType === 'none') { streakType = 'win'; streak++; }
        else break;
      } else if (t.outcome === 'loss') {
        if (streakType === 'loss' || streakType === 'none') { streakType = 'loss'; streak++; }
        else break;
      } else break;
    }

    return {
      totalTrades: closed.length,
      wins: wins.length,
      losses: losses.length,
      breakevens: breakevens.length,
      winRate,
      avgRR,
      totalPnlPips,
      totalPnlPercent,
      bestTrade,
      worstTrade,
      currentStreak: streak,
      streakType,
    };
  }
}

export const tradeJournalService = new TradeJournalService();
