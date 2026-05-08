import React, { useState, useEffect, useCallback } from 'react';
import { priceAlertService } from '../services/priceAlertService';
import { IconX } from './Icons';

const STORAGE_KEY = 'apex_crt_levels';

export interface CRTLevels {
  symbol: string;
  pdh: string;
  pdl: string;
  pwh: string;
  pwl: string;
  c1High: string;
  c1Low: string;
  c2Level: string;
  c3Target1: string;
  c3Target2: string;
  stopLoss: string;
  entry: string;
  notes: string;
}

const EMPTY: Omit<CRTLevels, 'symbol'> = {
  pdh: '', pdl: '', pwh: '', pwl: '',
  c1High: '', c1Low: '',
  c2Level: '',
  c3Target1: '', c3Target2: '',
  stopLoss: '', entry: '',
  notes: '',
};

const LEVEL_CONFIG = [
  { key: 'pdh',      label: 'PDH',      color: 'text-emerald-400', desc: 'Previous Day High' },
  { key: 'pdl',      label: 'PDL',      color: 'text-red-400',     desc: 'Previous Day Low' },
  { key: 'pwh',      label: 'PWH',      color: 'text-emerald-300', desc: 'Previous Week High' },
  { key: 'pwl',      label: 'PWL',      color: 'text-red-300',     desc: 'Previous Week Low' },
  { key: 'c1High',   label: 'C1 High',  color: 'text-blue-400',    desc: 'C1 Range Top' },
  { key: 'c1Low',    label: 'C1 Low',   color: 'text-blue-300',    desc: 'C1 Range Bottom' },
  { key: 'c2Level',  label: 'C2 Sweep', color: 'text-yellow-400',  desc: 'Turtle Soup Level' },
  { key: 'entry',    label: 'Entry',    color: 'text-trade-accent', desc: 'Model 1 entry' },
  { key: 'stopLoss', label: 'Stop',     color: 'text-red-500',     desc: 'SL beyond C2 wick' },
  { key: 'c3Target1',label: 'TP1',      color: 'text-purple-400',  desc: '50% target' },
  { key: 'c3Target2',label: 'TP2',      color: 'text-pink-400',    desc: 'Full range target' },
] as const;

interface Props {
  symbol: string;
  onSendToAgents: (context: string) => void;
  onNotification: (type: 'info' | 'success' | 'warning' | 'error', title: string, message: string) => void;
}

export const CRTLevelMarker: React.FC<Props> = ({ symbol, onSendToAgents, onNotification }) => {
  const [levels, setLevels] = useState<Omit<CRTLevels, 'symbol'>>({ ...EMPTY });
  const [bias, setBias] = useState<'BULLISH' | 'BEARISH' | ''>('');
  const [expandNotes, setExpandNotes] = useState(false);

  // Load saved levels for this symbol
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const all: Record<string, CRTLevels> = JSON.parse(saved);
      if (all[symbol]) {
        const { symbol: _sym, ...rest } = all[symbol];
        setLevels(rest);
      } else {
        setLevels({ ...EMPTY });
      }
    }
  }, [symbol]);

  const saveLevels = useCallback((updated: Omit<CRTLevels, 'symbol'>) => {
    const saved = localStorage.getItem(STORAGE_KEY);
    const all: Record<string, CRTLevels> = saved ? JSON.parse(saved) : {};
    all[symbol] = { symbol, ...updated };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  }, [symbol]);

  const handleChange = (key: keyof typeof EMPTY, value: string) => {
    const updated = { ...levels, [key]: value };
    setLevels(updated);
    saveLevels(updated);
  };

  const handleClear = () => {
    setLevels({ ...EMPTY });
    setBias('');
    saveLevels({ ...EMPTY });
    onNotification('info', 'Levels Cleared', `CRT levels for ${symbol} have been reset.`);
  };

  // Computed values
  const c1H = parseFloat(levels.c1High);
  const c1L = parseFloat(levels.c1Low);
  const entryP = parseFloat(levels.entry);
  const stopP = parseFloat(levels.stopLoss);
  const tp1P = parseFloat(levels.c3Target1);
  const tp2P = parseFloat(levels.c3Target2);

  const midpoint = (!isNaN(c1H) && !isNaN(c1L)) ? ((c1H + c1L) / 2) : null;
  const rangeSize = (!isNaN(c1H) && !isNaN(c1L)) ? (c1H - c1L) : null;

  const rr1 = (!isNaN(entryP) && !isNaN(stopP) && !isNaN(tp1P) && stopP !== entryP)
    ? Math.abs((tp1P - entryP) / (entryP - stopP)).toFixed(2)
    : null;
  const rr2 = (!isNaN(entryP) && !isNaN(stopP) && !isNaN(tp2P) && stopP !== entryP)
    ? Math.abs((tp2P - entryP) / (entryP - stopP)).toFixed(2)
    : null;

  const livePrice = priceAlertService.getPrice(symbol);

  const handleAutoFill = (key: keyof typeof EMPTY) => {
    if (livePrice) {
      handleChange(key, livePrice.toFixed(symbol === 'USDJPY' ? 3 : symbol === 'XAUUSD' ? 2 : 5));
      onNotification('info', 'Auto-filled', `${key} set to current price ${livePrice}`);
    }
  };

  const handleSetAlert = (key: keyof typeof EMPTY) => {
    const price = parseFloat(levels[key]);
    const liveP = priceAlertService.getPrice(symbol);
    if (isNaN(price)) return;
    const condition = (liveP && price > liveP) ? 'above' : 'below';
    const labelMap: Record<string, string> = {
      pdh: 'PDH', pdl: 'PDL', pwh: 'PWH', pwl: 'PWL',
      c1High: 'C1 High', c1Low: 'C1 Low', c2Level: 'C2 Sweep',
      entry: 'Entry', stopLoss: 'Stop Loss', c3Target1: 'TP1', c3Target2: 'TP2',
    };
    priceAlertService.addAlert({ symbol, targetPrice: price, label: labelMap[key] || key, condition, autoLaunchAgents: false });
    onNotification('success', 'Alert Set', `${labelMap[key]} alert at ${price} for ${symbol}`);
  };

  const buildAgentContext = () => {
    const lines = [
      `INSTRUMENT: ${symbol}`,
      `BIAS: ${bias || 'NOT SET'}`,
      bias === 'BULLISH'
        ? 'DIRECTION: Looking for BULLISH C3 expansion (buy setup)'
        : bias === 'BEARISH'
        ? 'DIRECTION: Looking for BEARISH C3 expansion (sell setup)'
        : '',
      '',
      '=== CRT LEVELS (OPERATOR MARKED) ===',
      levels.pdh     ? `Previous Day High (PDH): ${levels.pdh}` : '',
      levels.pdl     ? `Previous Day Low (PDL): ${levels.pdl}` : '',
      levels.pwh     ? `Previous Week High (PWH): ${levels.pwh}` : '',
      levels.pwl     ? `Previous Week Low (PWL): ${levels.pwl}` : '',
      '',
      levels.c1High  ? `C1 Range High: ${levels.c1High}` : '',
      levels.c1Low   ? `C1 Range Low: ${levels.c1Low}` : '',
      midpoint       ? `C1 Midpoint / 50% Level: ${midpoint.toFixed(5)} — ${livePrice && livePrice > midpoint ? 'PREMIUM (sell zone)' : 'DISCOUNT (buy zone)'}` : '',
      rangeSize      ? `C1 Range Size: ${rangeSize.toFixed(5)} (${(rangeSize * 10000).toFixed(1)} pips)` : '',
      '',
      levels.c2Level ? `C2 Turtle Soup Level: ${levels.c2Level}` : '',
      '',
      '=== TRADE PLAN ===',
      levels.entry    ? `Entry (Model 1): ${levels.entry}` : '',
      levels.stopLoss ? `Stop Loss: ${levels.stopLoss}` : '',
      levels.c3Target1 ? `TP1 (50% close): ${levels.c3Target1}${rr1 ? ` — RR 1:${rr1}` : ''}` : '',
      levels.c3Target2 ? `TP2 (full range): ${levels.c3Target2}${rr2 ? ` — RR 1:${rr2}` : ''}` : '',
      livePrice ? `\nCurrent Live Price: ${livePrice}` : '',
      levels.notes ? `\nOPERATOR NOTES: ${levels.notes}` : '',
    ].filter(Boolean).join('\n');

    return `The operator has manually marked the following CRT levels on the ${symbol} chart. Analyze this setup against the full CRT system and provide your specialist verdict.\n\n${lines}`;
  };

  const handleSendToAgents = () => {
    const ctx = buildAgentContext();
    onSendToAgents(ctx);
    onNotification('info', '🤖 Sending to 60 Agents', `CRT level context for ${symbol} dispatched to all agents.`);
  };

  const hasLevels = Object.values(levels).some(v => v !== '');

  return (
    <div className="flex flex-col h-full bg-gray-900/30 border-l border-gray-800 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-800 bg-gray-900/50 flex-shrink-0">
        <div>
          <div className="text-xs font-bold text-gray-200 font-mono">CRT LEVELS</div>
          <div className="text-[10px] text-gray-500">{symbol}</div>
        </div>
        <div className="flex items-center gap-2">
          {livePrice && (
            <span className="text-[10px] text-trade-accent font-mono bg-trade-accent/10 px-1.5 py-0.5 rounded">
              {livePrice.toFixed(symbol === 'USDJPY' ? 3 : 2)}
            </span>
          )}
          {hasLevels && (
            <button onClick={handleClear} className="text-[9px] text-red-400 border border-red-500/20 px-1.5 py-0.5 rounded hover:border-red-500/40 font-mono">
              CLEAR
            </button>
          )}
        </div>
      </div>

      {/* Bias selector */}
      <div className="px-3 py-2 border-b border-gray-800 flex-shrink-0">
        <div className="text-[10px] text-gray-500 font-mono mb-1.5">BIAS</div>
        <div className="flex gap-2">
          {(['BULLISH', 'BEARISH'] as const).map(b => (
            <button
              key={b}
              onClick={() => setBias(bias === b ? '' : b)}
              className={`flex-1 text-[10px] font-mono py-1.5 rounded border transition-colors ${
                bias === b
                  ? b === 'BULLISH'
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                    : 'bg-red-500/20 text-red-400 border-red-500/40'
                  : 'bg-gray-950 text-gray-500 border-gray-800 hover:border-gray-700'
              }`}
            >
              {b === 'BULLISH' ? '🐂' : '🐻'} {b}
            </button>
          ))}
        </div>
      </div>

      {/* Levels input */}
      <div className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        {LEVEL_CONFIG.map(({ key, label, color, desc }) => (
          <div key={key} className="group">
            <div className="flex items-center gap-1 mb-0.5">
              <span className={`text-[9px] font-mono font-bold ${color} w-16`}>{label}</span>
              <span className="text-[9px] text-gray-600 flex-1 truncate">{desc}</span>
              {livePrice && (
                <button
                  onClick={() => handleAutoFill(key as keyof typeof EMPTY)}
                  className="text-[8px] text-gray-600 hover:text-trade-accent opacity-0 group-hover:opacity-100 transition-all font-mono"
                  title="Fill with live price"
                >
                  LIVE
                </button>
              )}
              {levels[key as keyof typeof EMPTY] && (
                <button
                  onClick={() => handleSetAlert(key as keyof typeof EMPTY)}
                  className="text-[8px] text-yellow-600 hover:text-yellow-400 opacity-0 group-hover:opacity-100 transition-all font-mono"
                  title="Set price alert at this level"
                >
                  🔔
                </button>
              )}
            </div>
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={levels[key as keyof typeof EMPTY]}
                onChange={e => handleChange(key as keyof typeof EMPTY, e.target.value)}
                placeholder="—"
                step="any"
                className={`flex-1 bg-gray-950 border rounded px-2 py-1 text-[11px] font-mono focus:outline-none transition-colors ${
                  levels[key as keyof typeof EMPTY]
                    ? `border-gray-700 text-gray-200 focus:border-trade-accent/50`
                    : 'border-gray-800 text-gray-600 focus:border-gray-700'
                }`}
              />
              {levels[key as keyof typeof EMPTY] && (
                <button
                  onClick={() => handleChange(key as keyof typeof EMPTY, '')}
                  className="text-gray-700 hover:text-red-400 transition-colors"
                >
                  <IconX className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        ))}

        {/* Computed values */}
        {(midpoint || rangeSize) && (
          <div className="mt-3 pt-3 border-t border-gray-800 space-y-1">
            <div className="text-[9px] text-gray-500 font-mono uppercase tracking-wider mb-1.5">Computed</div>
            {midpoint && (
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-gray-500">50% Level</span>
                <span className={`font-bold ${livePrice && livePrice > midpoint ? 'text-red-400' : 'text-emerald-400'}`}>
                  {midpoint.toFixed(symbol === 'USDJPY' ? 3 : symbol === 'XAUUSD' ? 2 : 5)}
                  <span className="text-gray-600 ml-1 text-[9px]">
                    {livePrice && livePrice > midpoint ? 'PREMIUM' : 'DISCOUNT'}
                  </span>
                </span>
              </div>
            )}
            {rangeSize && (
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-gray-500">Range Size</span>
                <span className="text-gray-300">{(rangeSize * 10000).toFixed(1)} pips</span>
              </div>
            )}
            {rr1 && (
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-gray-500">RR to TP1</span>
                <span className={`font-bold ${parseFloat(rr1) >= 3 ? 'text-emerald-400' : parseFloat(rr1) >= 2 ? 'text-yellow-400' : 'text-red-400'}`}>
                  1:{rr1}
                </span>
              </div>
            )}
            {rr2 && (
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-gray-500">RR to TP2</span>
                <span className={`font-bold ${parseFloat(rr2) >= 4 ? 'text-emerald-400' : parseFloat(rr2) >= 3 ? 'text-yellow-400' : 'text-red-400'}`}>
                  1:{rr2}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Notes */}
        <div className="mt-2 pt-2 border-t border-gray-800">
          <button
            onClick={() => setExpandNotes(!expandNotes)}
            className="text-[10px] text-gray-500 font-mono hover:text-gray-300 transition-colors"
          >
            {expandNotes ? '▼' : '▶'} Notes
          </button>
          {expandNotes && (
            <textarea
              value={levels.notes}
              onChange={e => handleChange('notes', e.target.value)}
              placeholder="Observations, context, market notes..."
              className="w-full mt-1 bg-gray-950 border border-gray-800 rounded px-2 py-1.5 text-[11px] text-gray-300 font-mono focus:outline-none focus:border-gray-700 resize-none h-16 leading-relaxed"
            />
          )}
        </div>
      </div>

      {/* CRT Checklist badge */}
      {hasLevels && (
        <div className="px-3 py-2 border-t border-gray-800 flex-shrink-0">
          <div className="text-[9px] text-gray-600 font-mono mb-1 uppercase tracking-wider">CRT Checklist</div>
          <div className="flex flex-wrap gap-1">
            {[
              { key: 'c1High',   label: 'C1 ✓' },
              { key: 'c2Level',  label: 'C2 ✓' },
              { key: 'entry',    label: 'M1 ✓' },
              { key: 'stopLoss', label: 'SL ✓' },
              { key: 'c3Target1',label: 'TP ✓' },
            ].map(({ key, label }) => (
              <span
                key={key}
                className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                  levels[key as keyof typeof EMPTY]
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-gray-800 text-gray-600'
                }`}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Send to agents button */}
      <div className="p-3 border-t border-gray-800 flex-shrink-0">
        <button
          onClick={handleSendToAgents}
          disabled={!hasLevels}
          className="w-full text-xs font-mono py-2.5 bg-trade-accent/20 text-trade-accent border border-trade-accent/30 rounded-lg hover:bg-trade-accent/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
        >
          <span>🤖</span>
          <span>ANALYZE WITH 60 AGENTS</span>
        </button>
        {!hasLevels && (
          <p className="text-center text-[9px] text-gray-600 font-mono mt-1">Mark at least one level to send</p>
        )}
      </div>
    </div>
  );
};
