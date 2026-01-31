import React, { useEffect, useRef, useState } from 'react';
import { createChart, ColorType, IChartApi, ISeriesApi, CandlestickData } from 'lightweight-charts';
import { IconAlert } from './Icons';

interface TradingChartProps {
  symbol: string;
  visible: boolean;
}

export const TradingChart: React.FC<TradingChartProps> = ({ symbol, visible }) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Initialize Chart
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#030712' }, // Matching bg-gray-950
        textColor: '#9ca3af',
      },
      grid: {
        vertLines: { color: '#1f2937' },
        horzLines: { color: '#1f2937' },
      },
      width: chartContainerRef.current.clientWidth,
      height: 400,
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candlestickSeries = chart.addCandlestickSeries({
      upColor: '#10b981',
      downColor: '#f43f5e',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#f43f5e',
    });

    chartRef.current = chart;
    seriesRef.current = candlestickSeries;

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, []);

  // Fetch Data & Connect WebSocket
  useEffect(() => {
    if (!seriesRef.current) return;
    
    setLoading(true);
    setError(null);
    const cleanSymbol = symbol.toUpperCase().replace('USDT', '') + 'USDT'; // Ensure format

    // 1. Fetch Historical Data (Last 1000 candles)
    fetch(`https://api.binance.com/api/v3/klines?symbol=${cleanSymbol}&interval=1m&limit=1000`)
      .then(res => res.json())
      .then(data => {
        const candles: CandlestickData[] = data.map((d: any) => ({
          time: d[0] / 1000,
          open: parseFloat(d[1]),
          high: parseFloat(d[2]),
          low: parseFloat(d[3]),
          close: parseFloat(d[4]),
        }));
        
        if (seriesRef.current) {
            seriesRef.current.setData(candles);
            chartRef.current?.timeScale().fitContent();
        }
        setLoading(false);
      })
      .catch(err => {
        console.error("Failed to fetch historical data", err);
        setError("Failed to load historical chart data.");
        setLoading(false);
      });

    // 2. Connect WebSocket for Realtime Updates
    const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${cleanSymbol.toLowerCase()}@kline_1m`);

    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.e === 'kline') {
        const k = message.k;
        const candle: CandlestickData = {
          time: k.t / 1000,
          open: parseFloat(k.o),
          high: parseFloat(k.h),
          low: parseFloat(k.l),
          close: parseFloat(k.c),
        };
        seriesRef.current?.update(candle);
      }
    };

    return () => {
      ws.close();
    };
  }, [symbol]);

  if (!visible) return null;

  return (
    <div className="relative w-full border-b border-gray-800 bg-gray-950">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center z-10 bg-gray-950/80">
          <div className="flex items-center gap-2 text-trade-accent animate-pulse font-mono text-xs">
            LOADING CRT DATA FOR {symbol}...
          </div>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center z-10 bg-gray-950/90">
          <div className="flex items-center gap-2 text-red-500 font-mono text-xs">
            <IconAlert className="w-4 h-4" />
            {error}
          </div>
        </div>
      )}
      <div 
        ref={chartContainerRef} 
        className="w-full h-[400px]" 
        style={{ display: visible ? 'block' : 'none' }}
      />
      <div className="absolute top-2 left-2 bg-gray-900/80 backdrop-blur px-2 py-1 rounded text-[10px] text-gray-400 font-mono border border-gray-800">
        1M TIMEFRAME • {symbol} • BINANCE LIVE
      </div>
    </div>
  );
};