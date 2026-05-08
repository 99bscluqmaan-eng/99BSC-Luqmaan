import React, { useState, useEffect } from 'react';
import { TradeEntry, TradeOutcome, TradeDirection } from '../types';
import { tradeJournalService } from '../services/tradeJournalService';
import { IconX } from './Icons';

const SYMBOLS  = ['XAUUSD','EURUSD','GBPUSD','USDJPY','NAS100','US30','BTCUSDT','ETHUSDT'];
const SESSIONS = ['London Open','NY Open','London Close','Asian','Other'];

interface Props {
  onNotification: (type: 'info'|'success'|'warning'|'error', title: string, msg: string) => void;
  prefill?: Partial<TradeEntry>;
}

const OUTCOME_CFG: Record<TradeOutcome, { label: string; color: string; bg: string }> = {
  win:       { label: 'WIN',      color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  loss:      { label: 'LOSS',     color: 'text-red-400',     bg: 'bg-red-500/10 border-red-500/30'         },
  breakeven: { label: 'B/E',      color: 'text-yellow-400',  bg: 'bg-yellow-500/10 border-yellow-500/30'   },
  running:   { label: 'RUNNING',  color: 'text-blue-400',    bg: 'bg-blue-500/10 border-blue-500/30'       },
};

function fmt(n: number | undefined, dec = 1) {
  if (n == null) return '—';
  return (n > 0 ? '+' : '') + n.toFixed(dec);
}

export const TradeJournal: React.FC<Props> = ({ onNotification, prefill }) => {
  const [trades, setTrades]     = useState<TradeEntry[]>([]);
  const [tab, setTab]           = useState<'log'|'history'|'stats'>('log');
  const [closing, setClosing]   = useState<string | null>(null);

  // Form state
  const [symbol,       setSymbol]       = useState(prefill?.symbol       ?? 'XAUUSD');
  const [direction,    setDirection]    = useState<TradeDirection>(prefill?.direction ?? 'BUY');
  const [entryPrice,   setEntryPrice]   = useState(String(prefill?.entryPrice   ?? ''));
  const [stopLoss,     setStopLoss]     = useState(String(prefill?.stopLoss     ?? ''));
  const [tp1,          setTp1]          = useState(String(prefill?.tp1          ?? ''));
  const [tp2,          setTp2]          = useState(String(prefill?.tp2          ?? ''));
  const [riskPercent,  setRiskPercent]  = useState(String(prefill?.riskPercent  ?? '1'));
  const [session,      setSession]      = useState(prefill?.session ?? 'London Open');
  const [crtPhase,     setCrtPhase]     = useState(prefill?.crtPhase    ?? 'C2 Complete');
  const [notes,        setNotes]        = useState(prefill?.notes       ?? '');
  const [agentConviction, setAgentConviction] = useState(prefill?.agentConviction ?? '');
  const [agentVerdict, setAgentVerdict] = useState(prefill?.agentVerdict ?? '');

  // Close form state
  const [closeOutcome,  setCloseOutcome]  = useState<TradeOutcome>('win');
  const [closePnlPips,  setClosePnlPips]  = useState('');
  const [closePnlPct,   setClosePnlPct]   = useState('');

  const refresh = () => setTrades(tradeJournalService.getTrades());
  useEffect(() => { refresh(); }, []);

  // Update form when prefill changes (from AutoAnalysis)
  useEffect(() => {
    if (!prefill) return;
    if (prefill.symbol)       setSymbol(prefill.symbol);
    if (prefill.direction)    setDirection(prefill.direction);
    if (prefill.entryPrice)   setEntryPrice(String(prefill.entryPrice));
    if (prefill.stopLoss)     setStopLoss(String(prefill.stopLoss));
    if (prefill.tp1)          setTp1(String(prefill.tp1));
    if (prefill.tp2)          setTp2(String(prefill.tp2));
    if (prefill.agentVerdict) setAgentVerdict(prefill.agentVerdict);
    if (prefill.agentConviction) setAgentConviction(prefill.agentConviction);
    setTab('log');
  }, [prefill]);

  // Computed RR
  const ep = parseFloat(entryPrice);
  const sl = parseFloat(stopLoss);
  const t1 = parseFloat(tp1);
  const riskPips   = !isNaN(ep) && !isNaN(sl) ? Math.abs(ep - sl) : null;
  const rewardPips = !isNaN(ep) && !isNaN(t1) ? Math.abs(t1 - ep) : null;
  const rrRatio    = riskPips && rewardPips ? rewardPips / riskPips : null;

  const handleLogTrade = () => {
    if (!entryPrice || !stopLoss || !tp1) {
      onNotification('warning', 'Missing Fields', 'Entry, Stop Loss, and TP1 are required.');
      return;
    }
    tradeJournalService.addTrade({
      symbol,
      direction,
      entryPrice: ep,
      stopLoss: sl,
      tp1: t1,
      tp2: parseFloat(tp2) || undefined,
      riskPercent: parseFloat(riskPercent) || undefined,
      rrRatio: rrRatio ?? undefined,
      outcome: 'running',
      session,
      crtPhase,
      notes,
      agentVerdict,
      agentConviction,
      tags: [],
    });
    refresh();
    setTab('history');
    onNotification('success', 'Trade Logged', `${direction} ${symbol} @ ${entryPrice} recorded.`);
    // Reset
    setEntryPrice(''); setStopLoss(''); setTp1(''); setTp2(''); setNotes(''); setAgentVerdict(''); setAgentConviction('');
  };

  const handleCloseTrade = (id: string) => {
    const pips = parseFloat(closePnlPips);
    const pct  = parseFloat(closePnlPct);
    tradeJournalService.closeTrade(id, closeOutcome, isNaN(pips) ? undefined : pips, isNaN(pct) ? undefined : pct);
    refresh();
    setClosing(null);
    setClosePnlPips('');
    setClosePnlPct('');
    onNotification('success', 'Trade Closed', `Trade marked as ${closeOutcome.toUpperCase()}.`);
  };

  const handleDelete = (id: string) => {
    tradeJournalService.deleteTrade(id);
    refresh();
  };

  const stats = tradeJournalService.getStats();
  const running = trades.filter(t => t.outcome === 'running');
  const closed  = trades.filter(t => t.outcome !== 'running');

  return (
    <div className="flex-1 flex flex-col bg-gray-950 overflow-hidden">

      {/* Header */}
      <div className="flex-shrink-0 px-6 py-4 border-b border-gray-800 bg-gray-900/50">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">📓 TRADE JOURNAL</h2>
            <p className="text-xs text-gray-500 font-mono mt-0.5">Log trades · track performance · review agent calls</p>
          </div>
          {stats.totalTrades > 0 && (
            <div className="flex items-center gap-4 text-xs font-mono">
              <div className="text-center">
                <div className={`text-lg font-black ${stats.winRate >= 50 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {stats.winRate.toFixed(0)}%
                </div>
                <div className="text-gray-600">Win Rate</div>
              </div>
              <div className="text-center">
                <div className={`text-lg font-black ${stats.avgRR >= 2 ? 'text-emerald-400' : 'text-yellow-400'}`}>
                  1:{stats.avgRR.toFixed(1)}
                </div>
                <div className="text-gray-600">Avg RR</div>
              </div>
              <div className="text-center">
                <div className={`text-lg font-black ${stats.totalPnlPips >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {fmt(stats.totalPnlPips, 0)}
                </div>
                <div className="text-gray-600">Total Pips</div>
              </div>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-px mt-3 border border-gray-800 rounded-lg overflow-hidden w-fit">
          {(['log','history','stats'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 text-xs font-mono uppercase tracking-wider transition-colors ${
                tab === t ? 'bg-trade-accent/20 text-trade-accent' : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {t === 'log' ? '+ Log Trade' : t === 'history' ? `History (${trades.length})` : 'Stats'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">

        {/* ── LOG TAB ──────────────────────────────────────────────────────── */}
        {tab === 'log' && (
          <div className="max-w-xl mx-auto p-4 space-y-4">

            {prefill?.agentVerdict && (
              <div className="bg-trade-accent/5 border border-trade-accent/20 rounded-xl p-3 text-xs text-trade-accent font-mono">
                ✅ Pre-filled from agent analysis — review and log
              </div>
            )}

            {/* Direction + Symbol */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-gray-500 font-mono uppercase">Direction</label>
                <div className="flex gap-2 mt-1">
                  {(['BUY','SELL'] as TradeDirection[]).map(d => (
                    <button
                      key={d}
                      onClick={() => setDirection(d)}
                      className={`flex-1 text-xs font-bold font-mono py-2 rounded-lg border transition-colors ${
                        direction === d
                          ? d === 'BUY'
                            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                            : 'bg-red-500/20 text-red-400 border-red-500/40'
                          : 'bg-gray-900 text-gray-500 border-gray-800 hover:border-gray-700'
                      }`}
                    >{d === 'BUY' ? '🐂 BUY' : '🐻 SELL'}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-[10px] text-gray-500 font-mono uppercase">Symbol</label>
                <select
                  value={symbol}
                  onChange={e => setSymbol(e.target.value)}
                  className="w-full mt-1 bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50"
                >
                  {SYMBOLS.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>

            {/* Price levels */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Entry Price', val: entryPrice, set: setEntryPrice },
                { label: 'Stop Loss',   val: stopLoss,   set: setStopLoss   },
                { label: 'TP1 (50%)',   val: tp1,        set: setTp1        },
                { label: 'TP2 (Full)',  val: tp2,        set: setTp2        },
              ].map(({ label, val, set }) => (
                <div key={label}>
                  <label className="text-[10px] text-gray-500 font-mono uppercase">{label}</label>
                  <input
                    type="number"
                    value={val}
                    onChange={e => set(e.target.value)}
                    step="any"
                    placeholder="0.00"
                    className="w-full mt-1 bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-xs text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50"
                  />
                </div>
              ))}
            </div>

            {/* RR display */}
            {rrRatio && (
              <div className={`flex items-center justify-between text-xs font-mono px-3 py-2 rounded-lg border ${
                rrRatio >= 3 ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                : rrRatio >= 2 ? 'bg-yellow-500/10 border-yellow-500/20 text-yellow-400'
                : 'bg-red-500/10 border-red-500/20 text-red-400'
              }`}>
                <span>Risk / Reward</span>
                <span className="font-bold text-base">1:{rrRatio.toFixed(2)}</span>
                <span>{rrRatio >= 3 ? '✅ GOOD' : rrRatio >= 2 ? '⚠️ OK' : '❌ LOW'}</span>
              </div>
            )}

            {/* Session + CRT Phase + Risk */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[10px] text-gray-500 font-mono uppercase">Session</label>
                <select value={session} onChange={e => setSession(e.target.value)}
                  className="w-full mt-1 bg-gray-950 border border-gray-800 rounded-lg px-2 py-2 text-xs text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50">
                  {SESSIONS.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-gray-500 font-mono uppercase">CRT Stage</label>
                <select value={crtPhase} onChange={e => setCrtPhase(e.target.value)}
                  className="w-full mt-1 bg-gray-950 border border-gray-800 rounded-lg px-2 py-2 text-xs text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50">
                  {['C1 Forming','C2 Complete','C3 Entry','MSS Confirmed','Model 1'].map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-gray-500 font-mono uppercase">Risk %</label>
                <input type="number" value={riskPercent} onChange={e => setRiskPercent(e.target.value)}
                  step="0.5" min="0.1" max="5"
                  className="w-full mt-1 bg-gray-950 border border-gray-800 rounded-lg px-2 py-2 text-xs text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50" />
              </div>
            </div>

            {/* Agent conviction */}
            {(agentConviction || agentVerdict) && (
              <div className="bg-gray-900/60 border border-gray-800 rounded-lg p-3 space-y-1">
                <div className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">Agent Verdict</div>
                {agentConviction && <div className="text-xs text-trade-accent font-mono">Conviction: {agentConviction}</div>}
                {agentVerdict && (
                  <div className="text-[10px] text-gray-400 font-mono whitespace-pre-wrap line-clamp-4 leading-relaxed">
                    {agentVerdict.slice(0, 300)}{agentVerdict.length > 300 ? '...' : ''}
                  </div>
                )}
              </div>
            )}

            {/* Notes */}
            <div>
              <label className="text-[10px] text-gray-500 font-mono uppercase">Notes / Observations</label>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="What made you take this trade? What did you see?"
                className="w-full mt-1 bg-gray-950 border border-gray-800 rounded-lg px-3 py-2 text-xs text-gray-200 font-mono resize-none h-16 focus:outline-none focus:border-trade-accent/50 leading-relaxed"
              />
            </div>

            <button
              onClick={handleLogTrade}
              className="w-full py-3 bg-trade-accent/20 text-trade-accent border border-trade-accent/30 rounded-xl font-mono text-sm font-bold hover:bg-trade-accent/30 transition-colors"
            >
              📓 LOG TRADE
            </button>
          </div>
        )}

        {/* ── HISTORY TAB ──────────────────────────────────────────────────── */}
        {tab === 'history' && (
          <div className="max-w-2xl mx-auto p-4 space-y-3">

            {/* Running trades */}
            {running.length > 0 && (
              <div className="mb-2">
                <div className="text-[10px] text-blue-400 font-mono uppercase tracking-widest mb-2">
                  🔵 Open Trades ({running.length})
                </div>
                {running.map(trade => (
                  <TradeCard
                    key={trade.id}
                    trade={trade}
                    closing={closing === trade.id}
                    closeOutcome={closeOutcome}
                    closePnlPips={closePnlPips}
                    closePnlPct={closePnlPct}
                    onStartClose={() => setClosing(trade.id)}
                    onCancelClose={() => setClosing(null)}
                    onConfirmClose={() => handleCloseTrade(trade.id)}
                    onSetCloseOutcome={setCloseOutcome}
                    onSetClosePips={setClosePnlPips}
                    onSetClosePct={setClosePnlPct}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            )}

            {/* Closed trades */}
            {closed.length > 0 && (
              <div>
                <div className="text-[10px] text-gray-500 font-mono uppercase tracking-widest mb-2">
                  Closed Trades ({closed.length})
                </div>
                {closed.map(trade => (
                  <TradeCard
                    key={trade.id}
                    trade={trade}
                    closing={closing === trade.id}
                    closeOutcome={closeOutcome}
                    closePnlPips={closePnlPips}
                    closePnlPct={closePnlPct}
                    onStartClose={() => setClosing(trade.id)}
                    onCancelClose={() => setClosing(null)}
                    onConfirmClose={() => handleCloseTrade(trade.id)}
                    onSetCloseOutcome={setCloseOutcome}
                    onSetClosePips={setClosePnlPips}
                    onSetClosePct={setClosePnlPct}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            )}

            {trades.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="text-5xl opacity-10 mb-3">📓</div>
                <div className="text-gray-500 text-sm">No trades logged yet</div>
                <div className="text-gray-600 text-xs mt-1">Use the Log Trade tab to record your first trade</div>
              </div>
            )}
          </div>
        )}

        {/* ── STATS TAB ────────────────────────────────────────────────────── */}
        {tab === 'stats' && (
          <div className="max-w-xl mx-auto p-4 space-y-4">
            {stats.totalTrades === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="text-5xl opacity-10 mb-3">📊</div>
                <div className="text-gray-500 text-sm">No closed trades yet</div>
              </div>
            ) : (
              <>
                {/* Win/Loss breakdown */}
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: 'Trades',  value: stats.totalTrades, color: 'text-gray-200' },
                    { label: 'Wins',    value: stats.wins,         color: 'text-emerald-400' },
                    { label: 'Losses',  value: stats.losses,       color: 'text-red-400' },
                    { label: 'B/E',     value: stats.breakevens,   color: 'text-yellow-400' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="bg-gray-900/60 border border-gray-800 rounded-xl p-3 text-center">
                      <div className={`text-2xl font-black ${color}`}>{value}</div>
                      <div className="text-[10px] text-gray-500 font-mono mt-0.5">{label}</div>
                    </div>
                  ))}
                </div>

                {/* Win rate bar */}
                <div className="bg-gray-900/60 border border-gray-800 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-gray-400 font-mono">WIN RATE</span>
                    <span className={`text-xl font-black font-mono ${stats.winRate >= 50 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {stats.winRate.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${stats.winRate >= 50 ? 'bg-emerald-500' : 'bg-red-500'}`}
                      style={{ width: `${stats.winRate}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-gray-600 font-mono mt-1">
                    <span>0%</span><span>50%</span><span>100%</span>
                  </div>
                </div>

                {/* Key metrics */}
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Avg RR',         value: `1:${stats.avgRR.toFixed(2)}`,              color: stats.avgRR >= 2 ? 'text-emerald-400' : 'text-yellow-400' },
                    { label: 'Total Pips',     value: fmt(stats.totalPnlPips, 0) + ' pips',        color: stats.totalPnlPips >= 0 ? 'text-emerald-400' : 'text-red-400' },
                    { label: 'Total P&L %',    value: fmt(stats.totalPnlPercent) + '%',             color: stats.totalPnlPercent >= 0 ? 'text-emerald-400' : 'text-red-400' },
                    { label: 'Current Streak', value: `${stats.currentStreak} ${stats.streakType === 'win' ? '🔥' : stats.streakType === 'loss' ? '❄️' : ''}`, color: stats.streakType === 'win' ? 'text-emerald-400' : stats.streakType === 'loss' ? 'text-red-400' : 'text-gray-400' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="bg-gray-900/60 border border-gray-800 rounded-xl p-3">
                      <div className="text-[10px] text-gray-500 font-mono mb-1">{label}</div>
                      <div className={`text-base font-bold font-mono ${color}`}>{value}</div>
                    </div>
                  ))}
                </div>

                {/* Best / Worst */}
                {(stats.bestTrade || stats.worstTrade) && (
                  <div className="grid grid-cols-2 gap-3">
                    {stats.bestTrade && (
                      <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-3">
                        <div className="text-[10px] text-emerald-400 font-mono mb-1">🏆 BEST TRADE</div>
                        <div className="text-sm font-bold text-emerald-400">{fmt(stats.bestTrade.pnlPips, 0)} pips</div>
                        <div className="text-[10px] text-gray-500 font-mono">{stats.bestTrade.symbol} · {stats.bestTrade.direction}</div>
                      </div>
                    )}
                    {stats.worstTrade && (
                      <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-3">
                        <div className="text-[10px] text-red-400 font-mono mb-1">⚠️ WORST TRADE</div>
                        <div className="text-sm font-bold text-red-400">{fmt(stats.worstTrade.pnlPips, 0)} pips</div>
                        <div className="text-[10px] text-gray-500 font-mono">{stats.worstTrade.symbol} · {stats.worstTrade.direction}</div>
                      </div>
                    )}
                  </div>
                )}

                {/* CRT discipline check */}
                <div className="bg-gray-900/60 border border-gray-800 rounded-xl p-4">
                  <div className="text-[10px] text-gray-500 font-mono uppercase tracking-wider mb-3">CRT Discipline Score</div>
                  <div className="space-y-2">
                    {[
                      { label: 'Win Rate ≥ 50%',    pass: stats.winRate >= 50 },
                      { label: 'Avg RR ≥ 1:2',      pass: stats.avgRR >= 2 },
                      { label: 'Total P&L positive', pass: stats.totalPnlPips >= 0 },
                      { label: 'No loss streak > 3', pass: !(stats.streakType === 'loss' && stats.currentStreak > 3) },
                    ].map(({ label, pass }) => (
                      <div key={label} className="flex items-center gap-2 text-xs font-mono">
                        <span className={pass ? 'text-emerald-400' : 'text-red-400'}>{pass ? '✅' : '❌'}</span>
                        <span className={pass ? 'text-gray-300' : 'text-gray-500'}>{label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ── Trade Card sub-component ──────────────────────────────────────────────────
const TradeCard: React.FC<{
  trade: TradeEntry;
  closing: boolean;
  closeOutcome: TradeOutcome;
  closePnlPips: string;
  closePnlPct: string;
  onStartClose: () => void;
  onCancelClose: () => void;
  onConfirmClose: () => void;
  onSetCloseOutcome: (o: TradeOutcome) => void;
  onSetClosePips: (v: string) => void;
  onSetClosePct: (v: string) => void;
  onDelete: (id: string) => void;
}> = ({ trade, closing, closeOutcome, closePnlPips, closePnlPct, onStartClose, onCancelClose, onConfirmClose, onSetCloseOutcome, onSetClosePips, onSetClosePct, onDelete }) => {
  const cfg = OUTCOME_CFG[trade.outcome];
  const [showVerdict, setShowVerdict] = useState(false);

  return (
    <div className={`border rounded-xl mb-2 overflow-hidden ${cfg.bg}`}>
      <div className="flex items-start justify-between px-4 py-3">
        <div className="flex items-start gap-3">
          <div className={`text-xs font-black font-mono mt-0.5 ${trade.direction === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>
            {trade.direction === 'BUY' ? '🐂' : '🐻'} {trade.direction}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-gray-200 font-mono">{trade.symbol}</span>
              <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${cfg.bg} ${cfg.color}`}>{cfg.label}</span>
              {trade.rrRatio && <span className="text-[9px] text-gray-500 font-mono">1:{trade.rrRatio.toFixed(1)} RR</span>}
              {trade.agentConviction && <span className="text-[9px] text-trade-accent font-mono bg-trade-accent/10 px-1 rounded">🤖 {trade.agentConviction}</span>}
            </div>
            <div className="text-[10px] text-gray-500 font-mono mt-0.5 space-x-2">
              <span>@ {trade.entryPrice}</span>
              <span>SL {trade.stopLoss}</span>
              <span>TP1 {trade.tp1}</span>
              {trade.pnlPips != null && (
                <span className={trade.pnlPips >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                  {trade.pnlPips >= 0 ? '+' : ''}{trade.pnlPips.toFixed(1)} pips
                </span>
              )}
            </div>
            <div className="text-[9px] text-gray-600 font-mono mt-0.5 space-x-2">
              {trade.session && <span>{trade.session}</span>}
              {trade.crtPhase && <span>· {trade.crtPhase}</span>}
              <span>· {new Date(trade.openedAt).toLocaleDateString()}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {trade.agentVerdict && (
            <button onClick={() => setShowVerdict(!showVerdict)} className="text-[9px] text-trade-accent font-mono border border-trade-accent/20 px-1.5 py-0.5 rounded hover:border-trade-accent/40 transition-colors">
              {showVerdict ? 'HIDE' : 'VERDICT'}
            </button>
          )}
          {trade.outcome === 'running' && !closing && (
            <button onClick={onStartClose} className="text-[9px] text-yellow-400 font-mono border border-yellow-500/20 px-1.5 py-0.5 rounded hover:border-yellow-500/40 transition-colors">
              CLOSE
            </button>
          )}
          <button onClick={() => onDelete(trade.id)} className="text-gray-600 hover:text-red-400 transition-colors p-0.5">
            <IconX className="w-3 h-3" />
          </button>
        </div>
      </div>

      {trade.notes && (
        <div className="px-4 pb-2 text-[10px] text-gray-500 font-mono italic">{trade.notes}</div>
      )}

      {showVerdict && trade.agentVerdict && (
        <div className="px-4 pb-3 border-t border-gray-800/50">
          <div className="text-[9px] text-gray-600 font-mono uppercase mt-2 mb-1">Agent Verdict at Entry</div>
          <pre className="text-[9px] text-gray-400 font-mono whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto">
            {trade.agentVerdict.slice(0, 600)}
          </pre>
        </div>
      )}

      {closing && (
        <div className="px-4 pb-3 border-t border-gray-800/50 pt-3 space-y-2">
          <div className="text-[10px] text-gray-500 font-mono uppercase">Close Trade</div>
          <div className="flex gap-2">
            {(['win','loss','breakeven'] as TradeOutcome[]).map(o => (
              <button
                key={o}
                onClick={() => onSetCloseOutcome(o)}
                className={`flex-1 text-[10px] font-mono py-1.5 rounded border transition-colors ${
                  closeOutcome === o ? OUTCOME_CFG[o].bg + ' ' + OUTCOME_CFG[o].color : 'bg-gray-900 text-gray-500 border-gray-800'
                }`}
              >
                {OUTCOME_CFG[o].label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" value={closePnlPips} onChange={e => onSetClosePips(e.target.value)}
              placeholder="P&L pips (e.g. +45)"
              className="bg-gray-950 border border-gray-700 rounded px-2 py-1.5 text-xs font-mono text-gray-200 focus:outline-none focus:border-trade-accent/50" />
            <input type="number" value={closePnlPct} onChange={e => onSetClosePct(e.target.value)}
              placeholder="P&L % (e.g. +2.1)"
              className="bg-gray-950 border border-gray-700 rounded px-2 py-1.5 text-xs font-mono text-gray-200 focus:outline-none focus:border-trade-accent/50" />
          </div>
          <div className="flex gap-2">
            <button onClick={onConfirmClose} className="flex-1 text-xs font-mono py-1.5 bg-trade-accent/20 text-trade-accent border border-trade-accent/30 rounded hover:bg-trade-accent/30 transition-colors">
              CONFIRM CLOSE
            </button>
            <button onClick={onCancelClose} className="px-3 text-xs text-gray-500 border border-gray-800 rounded hover:border-gray-700 transition-colors">
              CANCEL
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
