import React from 'react';

export const Loader = () => {
  return (
    <div className="flex items-center space-x-2 p-4 bg-gray-900/50 rounded-lg border border-gray-800 w-fit">
      <div className="relative flex h-3 w-3">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-trade-accent opacity-75"></span>
        <span className="relative inline-flex rounded-full h-3 w-3 bg-trade-accent"></span>
      </div>
      <span className="text-trade-accent font-mono text-sm animate-pulse">APEX IS ANALYZING MARKET DATA...</span>
    </div>
  );
};