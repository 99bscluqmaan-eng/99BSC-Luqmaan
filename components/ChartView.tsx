import React, { useState, useCallback } from 'react';
import { TradingViewWidget } from './TradingViewWidget';
import { CRTLevelMarker } from './CRTLevelMarker';
import { priceAlertService } from '../services/priceAlertService';

const SYMBOL_OPTIONS = [
  { value: 'XAUUSD',  label: '🥇 XAU/USD',  group: 'Forex' },
  { value: 'EURUSD',  label: '€  EUR/USD',  group: 'Forex' },
  { value: 'GBPUSD',  label: '£  GBP/USD',  group: 'Forex' },
  { value: 'USDJPY',  label: '¥  USD/JPY',  group: 'Forex' },
  { value: 'NAS100',  label: '📊 NAS100',   group: 'Indices' },
  { value: 'US30',    label: '📊 US30',     group: 'Indices' },
  { value: 'BTCUSDT', label: '₿  BTC/USDT', group: 'Crypto' },
  { value: 'ETHUSDT', label: 'Ξ  ETH/USDT', group: 'Crypto' },
];

interface ChartViewProps {
  initialSymbol?: string;
  onNotification: (type: 'info' | 'success' | 'warning' | 'error', title: string, message: string) => void;
  onSendToAgents: (symbol: string, context: string) => void;
}

export const ChartView: React.FC<ChartViewProps> = ({
  initialSymbol = 'XAUUSD',
  onNotification,
  onSendToAgents,
}) => {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [showPanel, setShowPanel] = useState(true);

  const livePrice = priceAlertService.getPrice(symbol);

  const handleSendToAgents = useCallback((context: string) => {
    onSendToAgents(symbol, context);
  }, [symbol, onSendToAgents]);

  return (
    <div className="flex-1 flex flex-col bg-gray-950 overflow-hidden">

      {/* Top bar */}
      <div className="flex-shrink-0 flex items-center gap-3 px-4 py-2.5 border-b border-gray-800 bg-gray-900/50">
        {/* Symbol selector */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-gray-500 font-mono uppercase">Chart</span>
          <div className="flex items-center gap-1 flex-wrap">
            {SYMBOL_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => setSymbol(opt.value)}
                className={`text-xs font-mono px-2.5 py-1 rounded border transition-colors ${
                  symbol === opt.value
                    ? 'bg-trade-accent/20 text-trade-accent border-trade-accent/40'
                    : 'text-gray-500 border-gray-800 hover:text-gray-300 hover:border-gray-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live price badge */}
        {livePrice && (
          <div className="ml-2 flex items-center gap-1.5 bg-gray-900 border border-gray-800 px-2.5 py-1 rounded-lg">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-mono text-gray-300 font-bold">
              {livePrice.toFixed(symbol === 'USDJPY' ? 3 : symbol === 'XAUUSD' ? 2 : 5)}
            </span>
          </div>
        )}

        {/* CRT Panel toggle */}
        <button
          onClick={() => setShowPanel(!showPanel)}
          className={`ml-auto text-[10px] font-mono px-3 py-1.5 rounded border transition-colors ${
            showPanel
              ? 'bg-trade-accent/10 text-trade-accent border-trade-accent/30'
              : 'text-gray-500 border-gray-800 hover:text-gray-300'
          }`}
        >
          {showPanel ? '◀ Hide Levels' : '▶ CRT Levels'}
        </button>
      </div>

      {/* Main content: chart + panel */}
      <div className="flex-1 flex overflow-hidden">

        {/* Chart */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <TradingViewWidget
            symbol={symbol}
            interval="15"
            height={500}
          />

          {/* CRT quick reference bar */}
          <div className="flex-shrink-0 flex items-center gap-4 px-4 py-2 bg-gray-900/50 border-t border-gray-800 text-[10px] font-mono overflow-x-auto">
            <span className="text-gray-600 uppercase tracking-wider flex-shrink-0">CRT:</span>
            <span className="text-gray-500 flex-shrink-0">C1 = Range &amp; Liquidity</span>
            <span className="text-gray-700">→</span>
            <span className="text-yellow-600 flex-shrink-0">C2 = Turtle Soup (Manipulation)</span>
            <span className="text-gray-700">→</span>
            <span className="text-emerald-600 flex-shrink-0">C3 = Expansion (Your Trade)</span>
            <span className="text-gray-700 mx-2">|</span>
            <span className="text-gray-600 flex-shrink-0">Only trade C3. No Turtle Soup = No Trade.</span>
          </div>
        </div>

        {/* CRT Level Marker panel */}
        {showPanel && (
          <div className="flex-shrink-0 w-56 overflow-hidden">
            <CRTLevelMarker
              symbol={symbol}
              onSendToAgents={handleSendToAgents}
              onNotification={onNotification}
            />
          </div>
        )}
      </div>
    </div>
  );
};
