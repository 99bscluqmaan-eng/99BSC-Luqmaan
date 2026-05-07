import React, { useEffect, useState, useRef } from 'react';
import { MarketTicker, NotificationType } from '../types';
import { priceAlertService } from '../services/priceAlertService';

interface MarketWidgetProps {
  onNotification?: (type: NotificationType, title: string, message: string) => void;
  onSymbolSelect: (symbol: string) => void;
  currentSymbol: string;
}

const CRYPTO_STREAM = 'wss://stream.binance.com:9443/ws/btcusdt@ticker/ethusdt@ticker/solusdt@ticker/bnbusdt@ticker';

const FOREX_PAIRS = ['EURUSD', 'GBPUSD', 'USDJPY'];

async function fetchForexPrices(): Promise<Record<string, number>> {
  try {
    // Free, no API key needed — ECB reference rates
    const res = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
    if (!res.ok) throw new Error('forex fetch failed');
    const data = await res.json();
    return {
      EURUSD: 1 / data.rates.EUR,
      GBPUSD: 1 / data.rates.GBP,
      USDJPY: data.rates.JPY,
    };
  } catch {
    return {};
  }
}

async function fetchGoldPrice(): Promise<number | null> {
  try {
    // Coinbase public API — no key required
    const res = await fetch('https://api.coinbase.com/v2/prices/XAU-USD/spot');
    if (!res.ok) throw new Error('gold fetch failed');
    const data = await res.json();
    return parseFloat(data.data.amount);
  } catch {
    return null;
  }
}

export const MarketWidget: React.FC<MarketWidgetProps> = ({ onNotification, onSymbolSelect, currentSymbol }) => {
  const [tickers, setTickers] = useState<Record<string, MarketTicker>>({});
  const [forexPrices, setForexPrices] = useState<Record<string, number>>({});
  const [goldPrice, setGoldPrice] = useState<number | null>(null);
  const notifiedRef = useRef(false);

  // ── Binance WebSocket (crypto) ─────────────────────────────────────────────
  useEffect(() => {
    const ws = new WebSocket(CRYPTO_STREAM);

    ws.onopen = () => {
      if (!notifiedRef.current && onNotification) {
        onNotification('success', 'Market Data Stream', 'Connected to live exchange feeds.');
        notifiedRef.current = true;
      }
    };

    ws.onerror = () => {
      onNotification?.('error', 'Connection Error', 'Failed to connect to market data stream.');
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      const price = parseFloat(data.c);
      const ticker: MarketTicker = {
        symbol: data.s,
        price: price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        changePercent: parseFloat(data.P).toFixed(2),
      };
      setTickers(prev => ({ ...prev, [ticker.symbol]: ticker }));
      priceAlertService.updatePrice(ticker.symbol, price);
    };

    return () => ws.close();
  }, [onNotification]);

  // ── Forex polling (free, no key) ───────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      const prices = await fetchForexPrices();
      setForexPrices(prices);
      for (const [sym, price] of Object.entries(prices)) {
        priceAlertService.updatePrice(sym, price);
      }
    };
    load();
    const id = setInterval(load, 60_000); // refresh every 60s
    return () => clearInterval(id);
  }, []);

  // ── Gold polling (Coinbase public) ─────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      const price = await fetchGoldPrice();
      if (price) {
        setGoldPrice(price);
        priceAlertService.updatePrice('XAUUSD', price);
      }
    };
    load();
    const id = setInterval(load, 30_000); // refresh every 30s
    return () => clearInterval(id);
  }, []);

  const cryptoOrder = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'];

  return (
    <div className="bg-gray-900/50 border-b border-gray-800 p-2 overflow-x-auto no-scrollbar">
      <div className="flex items-center space-x-4 min-w-max px-2">

        {/* Live indicator */}
        <div className="flex items-center space-x-2 text-xs font-mono text-gray-500 border-r border-gray-800 pr-4 flex-shrink-0">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span>LIVE</span>
        </div>

        {/* Gold */}
        <button
          onClick={() => onSymbolSelect('XAUUSD')}
          className={`flex items-center space-x-2 text-sm transition-colors rounded px-2 py-1 flex-shrink-0 ${currentSymbol === 'XAUUSD' ? 'bg-gray-800 ring-1 ring-gray-700' : 'hover:bg-gray-800/50'}`}
        >
          <span className="font-bold text-yellow-400">XAU</span>
          <span className="font-mono text-white text-xs">
            {goldPrice ? `$${goldPrice.toFixed(2)}` : <span className="text-gray-600">—</span>}
          </span>
        </button>

        {/* Forex pairs */}
        {FOREX_PAIRS.map(sym => {
          const price = forexPrices[sym];
          const display = sym === 'USDJPY'
            ? price?.toFixed(3)
            : price?.toFixed(5);
          return (
            <button
              key={sym}
              onClick={() => onSymbolSelect(sym)}
              className={`flex items-center space-x-2 text-sm transition-colors rounded px-2 py-1 flex-shrink-0 ${currentSymbol === sym ? 'bg-gray-800 ring-1 ring-gray-700' : 'hover:bg-gray-800/50'}`}
            >
              <span className={`font-bold text-xs ${currentSymbol === sym ? 'text-trade-accent' : 'text-blue-400'}`}>{sym}</span>
              <span className="font-mono text-white text-xs">
                {display ?? <span className="text-gray-600 animate-pulse">—</span>}
              </span>
            </button>
          );
        })}

        {/* Divider */}
        <div className="h-4 w-px bg-gray-800 flex-shrink-0" />

        {/* Crypto */}
        {cryptoOrder.map(symbol => {
          const t = tickers[symbol];
          const isSelected = symbol === currentSymbol;
          if (!t) return (
            <div key={symbol} className="flex items-center space-x-2 animate-pulse flex-shrink-0">
              <span className="font-bold text-gray-500 text-xs">{symbol.replace('USDT', '')}</span>
              <span className="text-gray-700 text-xs">—</span>
            </div>
          );
          const isUp = !t.changePercent.startsWith('-');
          return (
            <button
              key={symbol}
              onClick={() => onSymbolSelect(symbol)}
              className={`flex items-center space-x-2 text-sm transition-colors rounded px-2 py-1 flex-shrink-0 ${isSelected ? 'bg-gray-800 ring-1 ring-gray-700' : 'hover:bg-gray-800/50'}`}
            >
              <span className={`font-bold text-xs ${isSelected ? 'text-trade-accent' : 'text-gray-400'}`}>
                {symbol.replace('USDT', '')}
              </span>
              <span className="font-mono text-white text-xs">${t.price}</span>
              <span className={`text-[10px] px-1 py-0.5 rounded ${isUp ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                {isUp ? '+' : ''}{t.changePercent}%
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
