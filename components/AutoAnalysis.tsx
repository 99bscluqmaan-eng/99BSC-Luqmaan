import React, { useState, useCallback, useRef, useEffect } from 'react';
import { AgentResult, AgentStatus, TradeEntry } from '../types';
import { ALL_AGENTS, AGENTS_BY_TIER, TIER_NAMES } from '../agents/agentDefinitions';
import { multiAgentOrchestrator } from '../services/multiAgentService';
import { priceAlertService } from '../services/priceAlertService';
import { TradingViewWidget } from './TradingViewWidget';

// ── Pairs ─────────────────────────────────────────────────────────────────────
const PAIRS = [
  { value: 'XAUUSD',  label: 'GOLD',    sub: 'XAU/USD', flag: '🥇' },
  { value: 'EURUSD',  label: 'EUR/USD', sub: 'Majors',   flag: '🇪🇺' },
  { value: 'GBPUSD',  label: 'GBP/USD', sub: 'Majors',   flag: '🇬🇧' },
  { value: 'USDJPY',  label: 'USD/JPY', sub: 'Majors',   flag: '🇯🇵' },
  { value: 'NAS100',  label: 'NAS100',  sub: 'Index',    flag: '📊' },
  { value: 'BTCUSDT', label: 'BTC',     sub: 'Crypto',   flag: '₿'  },
];

// ── Session helper (EAT = UTC+3, Somalia time) ────────────────────────────────
function getSessionInfo(): { label: string; isKillZone: boolean; eatTime: string } {
  const now = new Date();
  const eatMs = now.getTime() + 3 * 60 * 60 * 1000;
  const eat = new Date(eatMs);
  const h = eat.getUTCHours();
  const m = eat.getUTCMinutes();
  const eatTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} EAT`;

  if (h >= 11 && h < 13) return { label: 'LONDON OPEN KILL ZONE', isKillZone: true, eatTime };
  if (h >= 16 && h < 19) return { label: 'NY OPEN KILL ZONE',     isKillZone: true, eatTime };
  if (h >= 20 && h < 22) return { label: 'LONDON CLOSE',          isKillZone: true, eatTime };
  if (h >= 2  && h < 10) return { label: 'ASIAN SESSION (C1)',    isKillZone: false, eatTime };
  return { label: 'INTER-SESSION',   isKillZone: false, eatTime };
}

// ── Build auto prompt ─────────────────────────────────────────────────────────
function buildAutoPrompt(symbol: string, price: number | null): string {
  const { label: session, eatTime } = getSessionInfo();
  const now = new Date();
  const day = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][now.getDay()];

  return `AUTO CRT ANALYSIS — ${symbol}
Time (Somalia / EAT): ${eatTime} — ${day}
Current Session: ${session}
Live Price: ${price ?? 'use search to get current price'}

You are performing a FULL autonomous CRT analysis. Do NOT ask the operator for any information. Use your knowledge and search tools to find everything you need.

ANALYZE ${symbol} COMPLETELY:
1. Current order flow — bullish or bearish? Why?
2. Draw on Liquidity (DOL) — where is price being pulled?
3. Previous Day High (PDH) and Previous Day Low (PDL) — state exact levels
4. Previous Week High (PWH) and Previous Week Low (PWL)
5. C1 Range — identify the most recent range candle high and low
6. C2 Turtle Soup — has it happened? Price level of the sweep?
7. Market Structure Shift (MSS) — has it confirmed?
8. Model 1 entry — identify the last opposing candle before the move
9. Premium / Discount — is price in premium (sell zone) or discount (buy zone)?
10. Session timing — is this a kill zone? Is timing optimal?
11. Entry price, Stop Loss (10+ pips beyond wick), TP1 (50%), TP2 (full range)
12. Risk/Reward ratio
13. FINAL VERDICT: BUY / SELL / WAIT — with exact levels

Format ALL price levels clearly. Be specific with numbers.`;
}

// ── Parse key finding from agent output ──────────────────────────────────────
function extractKeyLine(agentId: string, output: string): string {
  const lines = output.split('\n').filter(l => l.trim());
  // Pick the most informative line based on agent type
  const keywords = ['BIAS', 'VERDICT', 'TREND', 'PHASE', 'REGIME', 'STATUS', 'C1_', 'C2_', 'C3_',
    'BULL_', 'BEAR_', 'SWEEP', 'STOP_HUNT', 'FOMO', 'CONVICTION', 'RR_', 'OVERALL'];
  for (const kw of keywords) {
    const match = lines.find(l => l.toUpperCase().startsWith(kw));
    if (match) return match.replace(/^[^:]+:\s*/, '').slice(0, 80);
  }
  return lines[0]?.slice(0, 80) ?? '—';
}

// ── Parse extracted levels from all outputs ──────────────────────────────────
function extractLevels(results: Record<string, AgentResult>): Record<string, string> {
  const text = Object.values(results).map(r => r.output).join('\n');
  const patterns: Record<string, RegExp[]> = {
    PDH:    [/PDH[:\s]+([0-9]+\.?[0-9]*)/i, /Previous Day High[:\s]+([0-9]+\.?[0-9]*)/i],
    PDL:    [/PDL[:\s]+([0-9]+\.?[0-9]*)/i, /Previous Day Low[:\s]+([0-9]+\.?[0-9]*)/i],
    'C1 High': [/C1[_\s]HIGH[:\s]+([0-9]+\.?[0-9]*)/i, /C1 Range.*?([0-9]{4,}\.?[0-9]*)/i],
    'C1 Low':  [/C1[_\s]LOW[:\s]+([0-9]+\.?[0-9]*)/i],
    'C2 Sweep':[/C2[_\s](?:LEVEL|SWEEP|DIRECTION)?[:\s]+.*?([0-9]{4,}\.?[0-9]*)/i, /TURTLE_SOUP.*?([0-9]{4,}\.?[0-9]*)/i],
    Entry:  [/ENTRY[_\s](?:ZONE|PRICE|TRIGGER)?[:\s]+([0-9]+\.?[0-9]*)/i],
    'Stop Loss':[/STOP[_\s](?:LEVEL|LOSS)?[:\s]+([0-9]+\.?[0-9]*)/i, /SL[:\s]+([0-9]+\.?[0-9]*)/i],
    TP1:    [/TP1[:\s]+([0-9]+\.?[0-9]*)/i, /FIRST.TARGET[:\s]+([0-9]+\.?[0-9]*)/i],
    TP2:    [/TP2[:\s]+([0-9]+\.?[0-9]*)/i, /SECOND.TARGET[:\s]+([0-9]+\.?[0-9]*)/i],
  };
  const found: Record<string, string> = {};
  for (const [label, rxList] of Object.entries(patterns)) {
    for (const rx of rxList) {
      const m = text.match(rx);
      if (m?.[1]) { found[label] = m[1]; break; }
    }
  }
  return found;
}

// ── Parse final verdict ───────────────────────────────────────────────────────
function parseVerdict(output: string): { action: string; bias: string; entry: string; sl: string; tp1: string; tp2: string; rr: string; conviction: string } {
  const get = (rx: RegExp) => (output.match(rx)?.[1] ?? '').trim().slice(0, 60);
  const biasRaw = get(/\*\*BIAS\*\*[:\s]+([A-Z\s/]+)/i) || get(/BIAS[:\s]+([A-Z]+)/i);
  const bias = biasRaw.includes('BULL') ? 'BUY' : biasRaw.includes('BEAR') ? 'SELL' : biasRaw.includes('NO') ? 'WAIT' : biasRaw || 'WAIT';
  return {
    action: bias,
    bias: biasRaw || bias,
    entry:      get(/Entry Zone[:\s]+([^\n]+)/i)   || get(/ENTRY[:\s]+([^\n]+)/i),
    sl:         get(/Stop Loss[:\s]+([^\n]+)/i)     || get(/STOP[:\s]+([^\n]+)/i),
    tp1:        get(/TP1[:\s]+([^\n]+)/i)           || get(/FIRST target[:\s]+([^\n]+)/i),
    tp2:        get(/TP2[:\s]+([^\n]+)/i)           || get(/SECOND target[:\s]+([^\n]+)/i),
    rr:         get(/Risk.Reward[:\s]+([^\n]+)/i)   || get(/RR[:\s]+([^\n]+)/i),
    conviction: get(/Conviction[:\s]+([^\n]+)/i),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
interface Props {
  onNotification: (type: 'info' | 'success' | 'warning' | 'error', title: string, message: string) => void;
  onLogTrade?: (prefill: Partial<TradeEntry>) => void;
}

export const AutoAnalysis: React.FC<Props> = ({ onNotification, onLogTrade }) => {
  const [symbol, setSymbol]       = useState('XAUUSD');
  const [running, setRunning]     = useState(false);
  const [results, setResults]     = useState<Record<string, AgentResult>>({});
  const [done, setDone]           = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [currentTier, setCurrentTier]       = useState<number | null>(null);
  const [recentActivity, setRecentActivity] = useState<{ name: string; icon: string; finding: string }[]>([]);
  const [verdict, setVerdict]     = useState<ReturnType<typeof parseVerdict> | null>(null);
  const [extractedLevels, setExtractedLevels] = useState<Record<string, string>>({});
  const activityRef  = useRef<HTMLDivElement>(null);
  const [showChart, setShowChart] = useState(true);

  const session = getSessionInfo();
  const livePrice = priceAlertService.getPrice(symbol);
  const total = ALL_AGENTS.length;
  const pct   = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  // Auto-scroll activity feed
  useEffect(() => {
    if (activityRef.current) {
      activityRef.current.scrollTop = activityRef.current.scrollHeight;
    }
  }, [recentActivity]);

  const handleAnalyze = useCallback(async () => {
    if (running) return;
    setRunning(true);
    setDone(false);
    setResults({});
    setCompletedCount(0);
    setCurrentTier(null);
    setRecentActivity([]);
    setVerdict(null);
    setExtractedLevels({});

    const prompt = buildAutoPrompt(symbol, livePrice);
    onNotification('info', '🚀 Auto-Analysis Launched', `60 agents analyzing ${symbol}. Stand by.`);

    try {
      const session = await multiAgentOrchestrator.runPipeline(
        prompt,
        undefined,
        (agentId: string, status: AgentStatus, output?: string) => {
          const agentDef = ALL_AGENTS.find(a => a.id === agentId);
          setResults(prev => ({
            ...prev,
            [agentId]: {
              agentId,
              agentName: agentDef?.name ?? agentId,
              tier: agentDef?.tier ?? 1,
              status,
              output: output ?? prev[agentId]?.output ?? '',
              startedAt:   status === 'running' ? new Date() : undefined,
              completedAt: (status === 'complete' || status === 'error') ? new Date() : undefined,
            },
          }));

          if (status === 'running' && agentDef) {
            setCurrentTier(agentDef.tier);
          }

          if (status === 'complete' && output && agentDef) {
            setCompletedCount(c => c + 1);
            const finding = extractKeyLine(agentId, output);
            setRecentActivity(prev => [
              ...prev.slice(-39),
              { name: agentDef.name, icon: agentDef.icon, finding },
            ]);
          }
        }
      );

      // Extract levels and verdict from all outputs
      setExtractedLevels(extractLevels(session.results));
      if (session.finalVerdict) {
        setVerdict(parseVerdict(session.finalVerdict));
      }

      setDone(true);
      setRunning(false);
      setCurrentTier(null);
      onNotification('success', '✅ Analysis Complete', `All 60 agents done. Your verdict is ready.`);
    } catch {
      setRunning(false);
      onNotification('error', 'Analysis Failed', 'Pipeline error — please retry.');
    }
  }, [symbol, livePrice, running, onNotification]);

  const handleAbort = () => {
    multiAgentOrchestrator.abort();
    setRunning(false);
    setCurrentTier(null);
    onNotification('warning', 'Aborted', 'Analysis stopped.');
  };

  const actionColor = verdict?.action === 'BUY'
    ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10'
    : verdict?.action === 'SELL'
    ? 'text-red-400 border-red-500/40 bg-red-500/10'
    : 'text-yellow-400 border-yellow-500/40 bg-yellow-500/10';

  return (
    <div className="flex-1 flex flex-col bg-gray-950 overflow-hidden">

      {/* ── Top bar ───────────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-4 py-3 border-b border-gray-800 bg-gray-900/60 backdrop-blur">
        <div className="flex items-center justify-between flex-wrap gap-3">

          {/* Pair selector */}
          <div className="flex items-center gap-2 flex-wrap">
            {PAIRS.map(p => {
              const price = priceAlertService.getPrice(p.value);
              return (
                <button
                  key={p.value}
                  onClick={() => { setSymbol(p.value); setDone(false); }}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-mono transition-all ${
                    symbol === p.value
                      ? 'bg-trade-accent/20 text-trade-accent border-trade-accent/40 shadow-lg shadow-trade-accent/10'
                      : 'bg-gray-900/60 text-gray-400 border-gray-800 hover:border-gray-600 hover:text-gray-200'
                  }`}
                >
                  <span>{p.flag}</span>
                  <span className="font-bold">{p.label}</span>
                  {price && (
                    <span className={`text-[9px] ${symbol === p.value ? 'text-trade-accent/70' : 'text-gray-600'}`}>
                      {price.toFixed(p.value === 'USDJPY' ? 3 : p.value === 'XAUUSD' || p.value === 'BTCUSDT' ? 2 : 4)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Session badge */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[10px] font-mono ${
            session.isKillZone
              ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/5'
              : 'text-gray-500 border-gray-800'
          }`}>
            {session.isKillZone && <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
            <span>{session.label}</span>
            <span className="text-gray-600">·</span>
            <span>{session.eatTime}</span>
          </div>
        </div>
      </div>

      {/* ── Body (scrollable) ─────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto">

        {/* Chart */}
        <div className="border-b border-gray-800">
          <div
            className="flex items-center gap-2 px-4 py-1.5 bg-gray-900/40 cursor-pointer hover:bg-gray-900/60 transition-colors"
            onClick={() => setShowChart(!showChart)}
          >
            <span className="text-[10px] text-gray-500 font-mono">{showChart ? '▼' : '▶'} LIVE CHART — {symbol}</span>
          </div>
          {showChart && (
            <TradingViewWidget symbol={symbol} interval="15" height={380} />
          )}
        </div>

        {/* MAIN ANALYZE BUTTON */}
        <div className="px-4 py-5 border-b border-gray-800">
          {!running && !done && (
            <button
              onClick={handleAnalyze}
              className="w-full py-5 rounded-2xl border-2 border-trade-accent/40 bg-gradient-to-r from-trade-accent/10 to-blue-500/10 text-trade-accent font-bold text-lg font-mono tracking-wider hover:border-trade-accent/70 hover:from-trade-accent/20 hover:to-blue-500/20 transition-all shadow-xl shadow-trade-accent/5 group"
            >
              <div className="flex items-center justify-center gap-3">
                <span className="text-2xl group-hover:scale-110 transition-transform">🚀</span>
                <div>
                  <div>ANALYZE {symbol} NOW</div>
                  <div className="text-xs text-trade-accent/60 font-normal mt-0.5">60 agents · full CRT analysis · auto levels · clear verdict</div>
                </div>
              </div>
            </button>
          )}

          {running && (
            <div className="space-y-3">
              {/* Progress bar */}
              <div className="flex items-center justify-between text-xs font-mono mb-1">
                <span className="text-trade-accent">
                  {currentTier ? `TIER ${currentTier} — ${TIER_NAMES[currentTier]}` : 'INITIALISING...'}
                </span>
                <span className="text-gray-400">{completedCount}/{total} agents · {pct}%</span>
              </div>
              <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-trade-accent to-blue-500 rounded-full transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {/* Tier dots */}
              <div className="flex items-center gap-1">
                {[1,2,3,4,5,6].map(t => (
                  <div key={t} className="flex-1 flex flex-col items-center gap-1">
                    <div className={`w-full h-1 rounded-full transition-all ${
                      (currentTier ?? 0) > t ? 'bg-emerald-500' :
                      currentTier === t ? 'bg-trade-accent animate-pulse' : 'bg-gray-800'
                    }`} />
                    <span className={`text-[8px] font-mono ${currentTier === t ? 'text-trade-accent' : 'text-gray-700'}`}>
                      T{t}
                    </span>
                  </div>
                ))}
              </div>
              <button
                onClick={handleAbort}
                className="w-full text-xs font-mono py-1.5 text-red-400 border border-red-500/20 rounded-lg hover:border-red-500/40 transition-colors"
              >
                ABORT ANALYSIS
              </button>
            </div>
          )}

          {done && !running && (
            <button
              onClick={handleAnalyze}
              className="w-full py-3 rounded-xl border border-gray-700 bg-gray-900/60 text-gray-400 font-mono text-sm hover:border-trade-accent/30 hover:text-trade-accent transition-all"
            >
              🔄 RE-ANALYZE {symbol}
            </button>
          )}
        </div>

        {/* ── Verdict card (shows when done) ────────────────────────────── */}
        {verdict && done && (
          <div className={`mx-4 mt-4 rounded-2xl border-2 p-5 ${actionColor}`}>
            <div className="text-[10px] font-mono uppercase tracking-widest opacity-60 mb-2">APEX VERDICT</div>
            <div className="flex items-center gap-3 mb-4">
              <div className="text-4xl font-black tracking-tight">
                {verdict.action === 'BUY' ? '🐂 BUY' : verdict.action === 'SELL' ? '🐻 SELL' : '⏳ WAIT'}
              </div>
              <div className="font-bold text-xl font-mono">{symbol}</div>
              {verdict.conviction && (
                <div className="ml-auto text-xs font-mono opacity-70">
                  Conviction: {verdict.conviction}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              {verdict.entry && (
                <div className="bg-black/20 rounded-lg p-2.5">
                  <div className="opacity-50 text-[9px] uppercase mb-0.5">Entry</div>
                  <div className="font-bold">{verdict.entry}</div>
                </div>
              )}
              {verdict.sl && (
                <div className="bg-black/20 rounded-lg p-2.5">
                  <div className="opacity-50 text-[9px] uppercase mb-0.5">Stop Loss</div>
                  <div className="font-bold text-red-400">{verdict.sl}</div>
                </div>
              )}
              {verdict.tp1 && (
                <div className="bg-black/20 rounded-lg p-2.5">
                  <div className="opacity-50 text-[9px] uppercase mb-0.5">TP1 — 50% close</div>
                  <div className="font-bold text-emerald-400">{verdict.tp1}</div>
                </div>
              )}
              {verdict.tp2 && (
                <div className="bg-black/20 rounded-lg p-2.5">
                  <div className="opacity-50 text-[9px] uppercase mb-0.5">TP2 — full target</div>
                  <div className="font-bold text-emerald-400">{verdict.tp2}</div>
                </div>
              )}
              {verdict.rr && (
                <div className="bg-black/20 rounded-lg p-2.5 col-span-2">
                  <div className="opacity-50 text-[9px] uppercase mb-0.5">Risk / Reward</div>
                  <div className="font-bold">{verdict.rr}</div>
                </div>
              )}
            </div>

            {/* Log trade button */}
            {onLogTrade && verdict.action !== 'WAIT' && (
              <button
                onClick={() => onLogTrade({
                  symbol,
                  direction: verdict.action as 'BUY' | 'SELL',
                  entryPrice: parseFloat(verdict.entry) || undefined,
                  stopLoss:   parseFloat(verdict.sl)    || undefined,
                  tp1:        parseFloat(verdict.tp1)   || undefined,
                  tp2:        parseFloat(verdict.tp2)   || undefined,
                  agentVerdict: results['apex_verdict']?.output ?? '',
                  agentConviction: verdict.conviction,
                  session: getSessionInfo().label,
                })}
                className="w-full mt-3 py-2.5 bg-black/30 border border-current/30 rounded-xl text-xs font-mono font-bold hover:bg-black/50 transition-colors"
              >
                📓 LOG THIS TRADE IN JOURNAL
              </button>
            )}
          </div>
        )}

        {/* ── Extracted levels grid ─────────────────────────────────────── */}
        {Object.keys(extractedLevels).length > 0 && (
          <div className="mx-4 mt-3 bg-gray-900/60 border border-gray-800 rounded-xl p-4">
            <div className="text-[10px] text-gray-500 font-mono uppercase tracking-widest mb-3">
              📍 Levels Identified by Agents
            </div>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(extractedLevels).map(([label, price]) => (
                <div key={label} className="bg-gray-950/80 border border-gray-800 rounded-lg px-2 py-1.5 text-center">
                  <div className="text-[9px] text-gray-500 font-mono">{label}</div>
                  <div className="text-xs text-gray-200 font-mono font-bold">{price}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Live agent activity feed ──────────────────────────────────── */}
        {recentActivity.length > 0 && (
          <div className="mx-4 mt-3 mb-4 bg-gray-900/40 border border-gray-800 rounded-xl overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-800 flex items-center justify-between">
              <span className="text-[10px] text-gray-500 font-mono uppercase tracking-widest">Agent Activity</span>
              {running && (
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-trade-accent animate-ping" />
                  <span className="text-[9px] text-trade-accent font-mono">LIVE</span>
                </div>
              )}
            </div>
            <div
              ref={activityRef}
              className="max-h-60 overflow-y-auto divide-y divide-gray-800/50"
            >
              {recentActivity.slice().reverse().map((a, i) => (
                <div key={i} className="flex items-start gap-2 px-4 py-2 hover:bg-gray-800/20 transition-colors">
                  <span className="text-sm flex-shrink-0 mt-0.5">{a.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] text-gray-400 font-mono truncate font-semibold">{a.name}</div>
                    <div className="text-[10px] text-gray-500 truncate">{a.finding}</div>
                  </div>
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0 mt-1.5" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty state */}
        {!running && !done && recentActivity.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center px-6">
            <div className="text-6xl opacity-10 mb-4">👁️</div>
            <div className="text-gray-500 text-sm font-mono mb-2">APEX INTELLIGENCE READY</div>
            <div className="text-gray-600 text-xs leading-relaxed max-w-xs">
              Select your pair above and press Analyze. 60 agents will identify all CRT levels, plan the trade, and tell you exactly what to do.
            </div>
            {session.isKillZone && (
              <div className="mt-4 text-xs text-emerald-400 font-mono bg-emerald-500/10 border border-emerald-500/20 px-4 py-2 rounded-lg">
                ✅ {session.label} — Prime trading window active
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
