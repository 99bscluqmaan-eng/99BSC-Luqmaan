import React, { useEffect, useRef, useState } from 'react';

interface TradingViewWidgetProps {
  symbol: string;
  interval?: string;
  height?: number;
}

const SYMBOL_MAP: Record<string, string> = {
  XAUUSD: 'TVC:GOLD',
  EURUSD: 'FX:EURUSD',
  GBPUSD: 'FX:GBPUSD',
  USDJPY: 'FX:USDJPY',
  BTCUSDT: 'BINANCE:BTCUSDT',
  ETHUSDT: 'BINANCE:ETHUSDT',
  SOLUSDT: 'BINANCE:SOLUSDT',
  BNBUSDT: 'BINANCE:BNBUSDT',
  NAS100: 'NASDAQ:NDX',
  US30: 'DJ:DJI',
};

const INTERVALS = [
  { label: 'M1',  value: '1'   },
  { label: 'M5',  value: '5'   },
  { label: 'M15', value: '15'  },
  { label: 'M30', value: '30'  },
  { label: 'H1',  value: '60'  },
  { label: 'H4',  value: '240' },
  { label: 'D1',  value: 'D'   },
  { label: 'W1',  value: 'W'   },
];

function toTVSymbol(symbol: string): string {
  return SYMBOL_MAP[symbol] ?? `BINANCE:${symbol}`;
}

export const TradingViewWidget: React.FC<TradingViewWidgetProps> = ({
  symbol,
  interval: initialInterval = '15',
  height = 500,
}) => {
  const [interval, setInterval] = useState(initialInterval);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const tvSymbol = toTVSymbol(symbol);

  const src = `https://www.tradingview.com/widgetembed/?` + new URLSearchParams({
    symbol: tvSymbol,
    interval,
    theme: 'dark',
    style: '1',
    locale: 'en',
    timezone: 'Etc/UTC',
    toolbar_bg: '#030712',
    enable_publishing: '0',
    hide_top_toolbar: '0',
    hide_legend: '0',
    hide_side_toolbar: '0',
    allow_symbol_change: '1',
    save_image: '0',
    withdateranges: '1',
  }).toString();

  return (
    <div className="flex flex-col h-full bg-gray-950">
      {/* Timeframe selector */}
      <div className="flex items-center gap-px px-3 py-2 border-b border-gray-800 bg-gray-900/50">
        <span className="text-[10px] text-gray-500 font-mono mr-2">TF:</span>
        {INTERVALS.map(tf => (
          <button
            key={tf.value}
            onClick={() => setInterval(tf.value)}
            className={`px-2 py-1 text-[10px] font-mono rounded transition-colors ${
              interval === tf.value
                ? 'bg-trade-accent/20 text-trade-accent border border-trade-accent/30'
                : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'
            }`}
          >
            {tf.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-[10px] text-gray-500 font-mono">{symbol} · LIVE</span>
        </div>
      </div>

      {/* TradingView chart */}
      <div className="flex-1 relative" style={{ minHeight: height }}>
        <iframe
          key={`${tvSymbol}-${interval}`}
          ref={iframeRef}
          src={src}
          className="w-full h-full border-0"
          style={{ minHeight: height }}
          allowFullScreen
          title={`${symbol} Chart`}
        />
      </div>
    </div>
  );
};
