import React, { useEffect, useState, useRef } from 'react';
import { MarketTicker, NotificationType } from '../types';

interface MarketWidgetProps {
  onNotification?: (type: NotificationType, title: string, message: string) => void;
  onSymbolSelect: (symbol: string) => void;
  currentSymbol: string;
}

export const MarketWidget: React.FC<MarketWidgetProps> = ({ onNotification, onSymbolSelect, currentSymbol }) => {
  const [tickers, setTickers] = useState<Record<string, MarketTicker>>({});
  const notifiedRef = useRef(false);

  useEffect(() => {
    // Using Binance Public WebSocket for real-time trade data
    const ws = new WebSocket('wss://stream.binance.com:9443/ws/btcusdt@ticker/ethusdt@ticker/solusdt@ticker/bnbusdt@ticker');

    ws.onopen = () => {
      if (!notifiedRef.current && onNotification) {
        onNotification('success', 'Market Data Stream', 'Connected to real-time high-frequency exchange feeds.');
        notifiedRef.current = true;
      }
    };

    ws.onerror = () => {
      if (onNotification) {
        onNotification('error', 'Connection Error', 'Failed to connect to market data stream.');
      }
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      // Binance ticker payload: s=symbol, c=lastPrice, P=priceChangePercent
      const ticker: MarketTicker = {
        symbol: data.s,
        price: parseFloat(data.c).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        changePercent: parseFloat(data.P).toFixed(2),
      };

      setTickers(prev => ({
        ...prev,
        [ticker.symbol]: ticker
      }));
    };

    return () => {
      ws.close();
    };
  }, [onNotification]);

  const displayOrder = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'];

  return (
    <div className="bg-gray-900/50 border-b border-gray-800 p-2 overflow-x-auto no-scrollbar">
      <div className="flex space-x-6 min-w-max px-4">
        <div className="flex items-center space-x-2 text-xs font-mono text-gray-500 border-r border-gray-800 pr-4">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span>LIVE MARKET</span>
        </div>
        {displayOrder.map(symbol => {
          const t = tickers[symbol];
          const isSelected = symbol === currentSymbol;
          
          if (!t) return (
             <div key={symbol} className="flex items-center space-x-2 animate-pulse">
                <span className="font-bold text-gray-400">{symbol.replace('USDT', '')}</span>
                <span className="text-gray-600">--.--</span>
             </div>
          );
          
          const isUp = !t.changePercent.startsWith('-');
          return (
            <button 
              key={symbol} 
              onClick={() => onSymbolSelect(symbol)}
              className={`flex items-center space-x-3 text-sm transition-colors rounded px-2 py-1 ${isSelected ? 'bg-gray-800 ring-1 ring-gray-700' : 'hover:bg-gray-800/50'}`}
            >
              <span className={`font-bold ${isSelected ? 'text-trade-accent' : 'text-gray-300'}`}>{symbol.replace('USDT', '')}</span>
              <span className="font-mono text-white">${t.price}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded ${isUp ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                {isUp ? '+' : ''}{t.changePercent}%
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};