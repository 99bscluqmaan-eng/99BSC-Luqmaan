import React, { useState, useEffect } from 'react';
import { PriceAlert } from '../types';
import { priceAlertService } from '../services/priceAlertService';
import { IconX } from './Icons';

const SYMBOLS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSDT', 'ETHUSDT', 'NAS100', 'US30'];

const LABEL_PRESETS = [
  'PDH', 'PDL', 'PWH', 'PWL',
  'C1 High', 'C1 Low', 'C2 Level',
  'Key Level', 'Order Block', 'FVG',
  'Liquidity', 'MSS Level', 'Custom',
];

const LABEL_COLORS: Record<string, string> = {
  PDH: 'text-emerald-400 bg-emerald-400/10',
  PDL: 'text-red-400 bg-red-400/10',
  PWH: 'text-emerald-400 bg-emerald-400/10',
  PWL: 'text-red-400 bg-red-400/10',
  'C1 High': 'text-blue-400 bg-blue-400/10',
  'C1 Low': 'text-blue-400 bg-blue-400/10',
  'C2 Level': 'text-yellow-400 bg-yellow-400/10',
  'Key Level': 'text-trade-accent bg-trade-accent/10',
  'Order Block': 'text-purple-400 bg-purple-400/10',
  FVG: 'text-pink-400 bg-pink-400/10',
  Liquidity: 'text-cyan-400 bg-cyan-400/10',
  'MSS Level': 'text-orange-400 bg-orange-400/10',
};

interface PriceAlertPanelProps {
  onNotification: (type: 'info' | 'success' | 'warning' | 'error', title: string, message: string) => void;
  onAutoLaunchAgents?: (symbol: string, alertLabel: string, price: number) => void;
}

function fmtPrice(price: number, symbol: string): string {
  if (symbol === 'USDJPY') return price.toFixed(3);
  if (symbol === 'XAUUSD') return price.toFixed(2);
  if (symbol === 'BTCUSDT') return price.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (symbol === 'ETHUSDT') return price.toFixed(2);
  return price.toFixed(5);
}

function proximityPct(current: number, target: number): number {
  return Math.abs((current - target) / target) * 100;
}

export const PriceAlertPanel: React.FC<PriceAlertPanelProps> = ({ onNotification, onAutoLaunchAgents }) => {
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [showForm, setShowForm] = useState(false);
  const [activeTab, setActiveTab] = useState<'active' | 'triggered'>('active');

  // Form fields
  const [symbol, setSymbol] = useState('XAUUSD');
  const [targetPrice, setTargetPrice] = useState('');
  const [label, setLabel] = useState('PDH');
  const [customLabel, setCustomLabel] = useState('');
  const [condition, setCondition] = useState<'above' | 'below'>('above');
  const [autoLaunch, setAutoLaunch] = useState(false);

  // Refresh every 2s
  useEffect(() => {
    const refresh = () => {
      setAlerts(priceAlertService.getAlerts());
      setPrices(priceAlertService.getPrices());
    };
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, []);

  // Wire up trigger callback
  useEffect(() => {
    priceAlertService.onTrigger((alert, price) => {
      onNotification(
        'warning',
        `🔔 Alert Triggered — ${alert.symbol}`,
        `${alert.label} level ${fmtPrice(alert.targetPrice, alert.symbol)} breached at ${fmtPrice(price, alert.symbol)}`
      );
      if (alert.autoLaunchAgents) {
        onAutoLaunchAgents?.(alert.symbol, alert.label, price);
      }
      setAlerts(priceAlertService.getAlerts());
    });
  }, [onNotification, onAutoLaunchAgents]);

  const handleAdd = () => {
    const price = parseFloat(targetPrice);
    if (isNaN(price) || price <= 0) return;
    const finalLabel = label === 'Custom' ? (customLabel.trim() || 'Alert') : label;
    priceAlertService.addAlert({ symbol, targetPrice: price, label: finalLabel, condition, autoLaunchAgents: autoLaunch });
    setAlerts(priceAlertService.getAlerts());
    setTargetPrice('');
    setShowForm(false);
    onNotification('success', 'Alert Set', `Watching ${symbol} — ${finalLabel} at ${fmtPrice(price, symbol)}`);
  };

  const handleRemove = (id: string) => {
    priceAlertService.removeAlert(id);
    setAlerts(priceAlertService.getAlerts());
  };

  const handleClearTriggered = () => {
    priceAlertService.clearTriggered();
    setAlerts(priceAlertService.getAlerts());
  };

  const activeAlerts = alerts.filter(a => !a.triggered);
  const triggeredAlerts = alerts.filter(a => a.triggered);

  // Auto-detect condition based on current price
  const handlePriceInput = (val: string) => {
    setTargetPrice(val);
    const p = parseFloat(val);
    const current = prices[symbol];
    if (!isNaN(p) && current) {
      setCondition(p > current ? 'above' : 'below');
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-gray-950 overflow-hidden">

      {/* Header */}
      <div className="flex-shrink-0 border-b border-gray-800 px-6 py-4 bg-gray-900/50">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span>🔔</span> PRICE ALERT SYSTEM
            </h2>
            <p className="text-xs text-gray-500 font-mono mt-0.5">
              Set CRT key level alerts — auto-trigger 60-agent analysis on breach
            </p>
          </div>
          <button
            onClick={() => setShowForm(!showForm)}
            className={`text-xs font-mono px-4 py-2 rounded-lg border transition-colors ${
              showForm
                ? 'bg-gray-800 text-gray-400 border-gray-700'
                : 'bg-trade-accent/20 text-trade-accent border-trade-accent/30 hover:bg-trade-accent/30'
            }`}
          >
            {showForm ? 'CANCEL' : '+ NEW ALERT'}
          </button>
        </div>

        {/* Live prices bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {SYMBOLS.slice(0, 6).map(sym => {
            const p = prices[sym];
            return (
              <button
                key={sym}
                onClick={() => { setSymbol(sym); setShowForm(true); }}
                className="flex-shrink-0 flex items-center gap-2 bg-gray-900/60 border border-gray-800 hover:border-trade-accent/40 px-2.5 py-1.5 rounded-lg transition-colors"
              >
                <span className="text-[10px] text-gray-500 font-mono">{sym.replace('USDT', '')}</span>
                <span className="text-xs font-bold text-white font-mono">
                  {p ? fmtPrice(p, sym) : <span className="text-gray-600">—</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Add Alert Form */}
      {showForm && (
        <div className="flex-shrink-0 border-b border-gray-800 p-4 bg-gray-900/30">
          <div className="max-w-2xl mx-auto space-y-3">
            <div className="text-[10px] font-mono text-trade-accent uppercase tracking-widest">Configure Alert</div>

            <div className="grid grid-cols-2 gap-3">
              {/* Symbol */}
              <div>
                <label className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">Pair / Instrument</label>
                <select
                  value={symbol}
                  onChange={e => setSymbol(e.target.value)}
                  className="w-full mt-1 bg-gray-950 border border-gray-700 rounded px-2 py-1.5 text-xs text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50"
                >
                  {SYMBOLS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              {/* Target Price */}
              <div>
                <label className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">
                  Target Price{prices[symbol] ? ` (live: ${fmtPrice(prices[symbol], symbol)})` : ''}
                </label>
                <input
                  type="number"
                  value={targetPrice}
                  onChange={e => handlePriceInput(e.target.value)}
                  placeholder="e.g. 2350.00"
                  step="any"
                  className="w-full mt-1 bg-gray-950 border border-gray-700 rounded px-2 py-1.5 text-xs text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Label */}
              <div>
                <label className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">Level Type</label>
                <select
                  value={label}
                  onChange={e => setLabel(e.target.value)}
                  className="w-full mt-1 bg-gray-950 border border-gray-700 rounded px-2 py-1.5 text-xs text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50"
                >
                  {LABEL_PRESETS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
                {label === 'Custom' && (
                  <input
                    value={customLabel}
                    onChange={e => setCustomLabel(e.target.value)}
                    placeholder="e.g. Weekly OB top"
                    className="w-full mt-1 bg-gray-950 border border-gray-700 rounded px-2 py-1.5 text-xs text-gray-200 font-mono focus:outline-none focus:border-trade-accent/50"
                  />
                )}
              </div>

              {/* Condition */}
              <div>
                <label className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">Trigger When Price</label>
                <div className="flex mt-1 gap-2">
                  <button
                    onClick={() => setCondition('above')}
                    className={`flex-1 text-xs font-mono py-1.5 rounded border transition-colors ${
                      condition === 'above'
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                        : 'bg-gray-900 text-gray-500 border-gray-700 hover:border-gray-600'
                    }`}
                  >
                    ↑ ABOVE
                  </button>
                  <button
                    onClick={() => setCondition('below')}
                    className={`flex-1 text-xs font-mono py-1.5 rounded border transition-colors ${
                      condition === 'below'
                        ? 'bg-red-500/20 text-red-400 border-red-500/40'
                        : 'bg-gray-900 text-gray-500 border-gray-700 hover:border-gray-600'
                    }`}
                  >
                    ↓ BELOW
                  </button>
                </div>
              </div>
            </div>

            {/* Auto-launch toggle */}
            <div
              className="flex items-center justify-between bg-gray-900/60 border border-gray-800 rounded-lg px-3 py-2.5 cursor-pointer"
              onClick={() => setAutoLaunch(!autoLaunch)}
            >
              <div>
                <div className="text-xs text-gray-200 font-mono flex items-center gap-2">
                  🤖 Auto-Launch 60-Agent Analysis
                  {autoLaunch && <span className="text-[9px] text-trade-accent bg-trade-accent/10 px-1 rounded font-mono">ENABLED</span>}
                </div>
                <div className="text-[10px] text-gray-500 mt-0.5">
                  When this alert triggers, instantly fire the full multi-agent pipeline
                </div>
              </div>
              <div className={`relative w-10 h-5 rounded-full border transition-all flex-shrink-0 ${autoLaunch ? 'bg-trade-accent border-trade-accent' : 'bg-gray-800 border-gray-700'}`}>
                <div className={`absolute top-0.5 w-3.5 h-3.5 bg-white rounded-full transition-transform ${autoLaunch ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </div>
            </div>

            <button
              onClick={handleAdd}
              disabled={!targetPrice || isNaN(parseFloat(targetPrice)) || parseFloat(targetPrice) <= 0}
              className="w-full text-xs font-mono py-2 bg-trade-accent/20 text-trade-accent border border-trade-accent/30 rounded-lg hover:bg-trade-accent/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              SET ALERT — {symbol} {condition === 'above' ? '↑' : '↓'} {targetPrice || '?'}
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex-shrink-0 flex border-b border-gray-800">
        <button
          onClick={() => setActiveTab('active')}
          className={`flex-1 text-xs font-mono py-2.5 transition-colors border-b-2 ${
            activeTab === 'active' ? 'text-trade-accent border-trade-accent' : 'text-gray-500 border-transparent hover:text-gray-300'
          }`}
        >
          ACTIVE ({activeAlerts.length})
        </button>
        <button
          onClick={() => setActiveTab('triggered')}
          className={`flex-1 text-xs font-mono py-2.5 transition-colors border-b-2 ${
            activeTab === 'triggered' ? 'text-emerald-400 border-emerald-500' : 'text-gray-500 border-transparent hover:text-gray-300'
          }`}
        >
          TRIGGERED ({triggeredAlerts.length})
        </button>
      </div>

      {/* Alert List */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'active' ? (
          activeAlerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-3 py-16">
              <div className="text-5xl opacity-10">🔔</div>
              <div className="text-gray-500 text-sm">No active alerts</div>
              <div className="text-xs text-gray-600 max-w-xs leading-relaxed">
                Set alerts at CRT key levels — PDH, PDL, C1 boundaries, Order Blocks. When price hits the level you get notified and agents auto-fire.
              </div>
              <button
                onClick={() => setShowForm(true)}
                className="text-xs font-mono px-4 py-2 bg-trade-accent/10 text-trade-accent border border-trade-accent/20 rounded-lg hover:bg-trade-accent/20 transition-colors"
              >
                + SET YOUR FIRST ALERT
              </button>
            </div>
          ) : (
            <div className="space-y-2 max-w-2xl mx-auto">
              {activeAlerts.map(alert => (
                <AlertCard key={alert.id} alert={alert} prices={prices} onRemove={handleRemove} />
              ))}
            </div>
          )
        ) : (
          triggeredAlerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-3 py-16">
              <div className="text-5xl opacity-10">✅</div>
              <div className="text-gray-500 text-sm">No triggered alerts yet</div>
            </div>
          ) : (
            <div className="space-y-2 max-w-2xl mx-auto">
              <div className="flex justify-end mb-2">
                <button
                  onClick={handleClearTriggered}
                  className="text-[10px] text-red-400 font-mono border border-red-500/20 px-2 py-1 rounded hover:border-red-500/40 transition-colors"
                >
                  CLEAR HISTORY
                </button>
              </div>
              {triggeredAlerts.map(alert => (
                <AlertCard key={alert.id} alert={alert} prices={prices} onRemove={handleRemove} triggered />
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
};

const AlertCard: React.FC<{
  alert: PriceAlert;
  prices: Record<string, number>;
  onRemove: (id: string) => void;
  triggered?: boolean;
}> = ({ alert, prices, onRemove, triggered = false }) => {
  const current = prices[alert.symbol];
  const isClose = current ? proximityPct(current, alert.targetPrice) < 0.4 : false;
  const labelColor = LABEL_COLORS[alert.label] ?? 'text-trade-accent bg-trade-accent/10';
  const distance = current ? ((current - alert.targetPrice) / alert.targetPrice * 100) : null;

  return (
    <div className={`border rounded-lg p-3 transition-all ${
      triggered
        ? 'border-emerald-500/30 bg-emerald-500/5'
        : isClose
        ? 'border-yellow-500/50 bg-yellow-500/5'
        : alert.condition === 'above'
        ? 'border-gray-700/60 bg-gray-900/40 hover:border-gray-600'
        : 'border-gray-700/60 bg-gray-900/40 hover:border-gray-600'
    }`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 flex-1 min-w-0">
          <span className="text-base mt-0.5 flex-shrink-0">{triggered ? '✅' : isClose ? '⚠️' : alert.condition === 'above' ? '↑' : '↓'}</span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-gray-200 font-mono">{alert.symbol}</span>
              <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${labelColor}`}>{alert.label}</span>
              {alert.autoLaunchAgents && (
                <span className="text-[9px] text-purple-400 font-mono bg-purple-400/10 px-1 py-0.5 rounded">🤖 AUTO</span>
              )}
              {isClose && !triggered && (
                <span className="text-[9px] text-yellow-400 font-mono bg-yellow-400/10 px-1 py-0.5 rounded animate-pulse">NEAR</span>
              )}
            </div>

            <div className="text-[10px] text-gray-500 font-mono mt-0.5 flex flex-wrap gap-x-2">
              <span>{alert.condition === 'above' ? '↑ above' : '↓ below'} <span className="text-gray-300">{fmtPrice(alert.targetPrice, alert.symbol)}</span></span>
              {current && !triggered && (
                <span>now: <span className="text-gray-400">{fmtPrice(current, alert.symbol)}</span></span>
              )}
              {distance !== null && !triggered && (
                <span className={Math.abs(distance) < 0.5 ? 'text-yellow-500' : 'text-gray-600'}>
                  {distance > 0 ? '+' : ''}{distance.toFixed(2)}%
                </span>
              )}
              {triggered && alert.triggeredAt && (
                <span className="text-emerald-400">triggered at {fmtPrice(alert.targetPrice, alert.symbol)} · {new Date(alert.triggeredAt).toLocaleTimeString()}</span>
              )}
            </div>
          </div>
        </div>
        <button
          onClick={() => onRemove(alert.id)}
          className="text-gray-600 hover:text-red-400 transition-colors p-0.5 flex-shrink-0"
        >
          <IconX className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
