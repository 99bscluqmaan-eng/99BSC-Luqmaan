import React, { useState } from 'react';
import { AgentDefinition, AgentResult, AgentKnowledge } from '../types';

interface AgentCardProps {
  agent: AgentDefinition;
  result?: AgentResult;
  knowledge?: AgentKnowledge | null;
  onUploadKnowledge: (agentId: string, script: string, fileName: string) => void;
  onRemoveKnowledge: (agentId: string) => void;
  isCompact?: boolean;
}

const STATUS_CONFIG = {
  idle:    { label: 'IDLE',     dot: 'bg-gray-600',            text: 'text-gray-500'   },
  pending: { label: 'QUEUED',   dot: 'bg-yellow-500 animate-pulse', text: 'text-yellow-400' },
  running: { label: 'RUNNING',  dot: 'bg-cyan-400 animate-ping',    text: 'text-cyan-400'   },
  complete:{ label: 'DONE',     dot: 'bg-emerald-500',          text: 'text-emerald-400' },
  error:   { label: 'ERROR',    dot: 'bg-red-500',              text: 'text-red-400'    },
};

export const AgentCard: React.FC<AgentCardProps> = ({
  agent,
  result,
  knowledge,
  onUploadKnowledge,
  onRemoveKnowledge,
  isCompact = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showKnowledgeInput, setShowKnowledgeInput] = useState(false);
  const [knowledgeText, setKnowledgeText] = useState('');

  const status = result?.status ?? 'idle';
  const cfg = STATUS_CONFIG[status];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result as string;
      onUploadKnowledge(agent.id, content, file.name);
      setShowKnowledgeInput(false);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePasteKnowledge = () => {
    if (knowledgeText.trim()) {
      onUploadKnowledge(agent.id, knowledgeText.trim(), 'manual-script');
      setKnowledgeText('');
      setShowKnowledgeInput(false);
    }
  };

  if (isCompact) {
    return (
      <div
        className={`
          flex items-center gap-2 px-2 py-1.5 rounded border cursor-pointer transition-all
          ${status === 'running' ? 'border-cyan-500/50 bg-cyan-500/5' : ''}
          ${status === 'complete' ? 'border-emerald-500/30 bg-emerald-500/5' : ''}
          ${status === 'error' ? 'border-red-500/30 bg-red-500/5' : ''}
          ${status === 'pending' ? 'border-yellow-500/20 bg-yellow-500/5' : ''}
          ${status === 'idle' ? 'border-gray-800 hover:border-gray-700' : ''}
        `}
        onClick={() => setExpanded(!expanded)}
        title={agent.name}
      >
        <span className="text-sm">{agent.icon}</span>
        <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${cfg.dot}`} />
        <span className="text-xs text-gray-300 truncate flex-1">{agent.name}</span>
        {knowledge && (
          <span className="text-[9px] text-trade-accent font-mono bg-trade-accent/10 px-1 rounded">
            KB
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`
        rounded-lg border transition-all duration-200
        ${status === 'running' ? 'border-cyan-500/60 bg-cyan-500/5 shadow-lg shadow-cyan-500/10' : ''}
        ${status === 'complete' ? 'border-emerald-500/40 bg-emerald-500/5' : ''}
        ${status === 'error' ? 'border-red-500/40 bg-red-500/5' : ''}
        ${status === 'pending' ? 'border-yellow-500/30 bg-yellow-500/5' : ''}
        ${status === 'idle' ? 'border-gray-800 bg-gray-900/30' : ''}
      `}
    >
      {/* Header */}
      <div
        className="flex items-center gap-2 p-3 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="text-base leading-none">{agent.icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-semibold text-gray-200 truncate">{agent.name}</span>
            {agent.isMaster && (
              <span className="text-[9px] text-yellow-400 font-mono bg-yellow-400/10 px-1 py-0.5 rounded border border-yellow-400/20">MASTER</span>
            )}
            {agent.useSearch && (
              <span className="text-[9px] text-blue-400 font-mono bg-blue-400/10 px-1 py-0.5 rounded border border-blue-400/20">🔍 SEARCH</span>
            )}
            {knowledge && (
              <span className="text-[9px] text-trade-accent font-mono bg-trade-accent/10 px-1 py-0.5 rounded border border-trade-accent/20">KB</span>
            )}
          </div>
          <div className="text-[10px] text-gray-500 truncate">{agent.role}</div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <div className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
          <span className={`text-[9px] font-mono ${cfg.text}`}>{cfg.label}</span>
        </div>
      </div>

      {/* Running animation */}
      {status === 'running' && (
        <div className="px-3 pb-2">
          <div className="flex gap-1">
            {[...Array(12)].map((_, i) => (
              <div
                key={i}
                className="flex-1 h-0.5 bg-cyan-500/30 rounded-full overflow-hidden"
              >
                <div
                  className="h-full bg-cyan-400 rounded-full animate-pulse"
                  style={{ animationDelay: `${i * 80}ms` }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Expanded output */}
      {expanded && (
        <div className="border-t border-gray-800 px-3 py-2 space-y-2">
          {result?.output && (
            <div className="text-xs text-gray-300 font-mono whitespace-pre-wrap bg-black/30 rounded p-2 max-h-48 overflow-y-auto leading-relaxed">
              {result.output}
            </div>
          )}
          {result?.error && (
            <div className="text-xs text-red-400 font-mono bg-red-500/10 rounded p-2">
              Error: {result.error}
            </div>
          )}
          {result?.startedAt && result?.completedAt && (
            <div className="text-[10px] text-gray-600 font-mono">
              Duration: {((result.completedAt.getTime() - result.startedAt.getTime()) / 1000).toFixed(1)}s
            </div>
          )}

          {/* Knowledge management */}
          <div className="border-t border-gray-800 pt-2">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">
                Custom Knowledge
              </span>
              <div className="flex gap-1">
                {knowledge && (
                  <button
                    onClick={() => onRemoveKnowledge(agent.id)}
                    className="text-[9px] text-red-400 hover:text-red-300 font-mono px-1.5 py-0.5 rounded border border-red-500/20 hover:border-red-500/40 transition-colors"
                  >
                    CLEAR
                  </button>
                )}
                <button
                  onClick={() => setShowKnowledgeInput(!showKnowledgeInput)}
                  className="text-[9px] text-trade-accent hover:text-cyan-300 font-mono px-1.5 py-0.5 rounded border border-trade-accent/30 hover:border-trade-accent/50 transition-colors"
                >
                  {showKnowledgeInput ? 'CANCEL' : knowledge ? 'UPDATE' : 'ADD'}
                </button>
              </div>
            </div>

            {knowledge && !showKnowledgeInput && (
              <div className="text-[10px] text-gray-500 font-mono">
                Script: {knowledge.fileName || 'manual'} •{' '}
                {new Date(knowledge.uploadedAt).toLocaleDateString()}
              </div>
            )}

            {showKnowledgeInput && (
              <div className="space-y-2">
                <textarea
                  value={knowledgeText}
                  onChange={(e) => setKnowledgeText(e.target.value)}
                  placeholder="Paste your script/knowledge here..."
                  className="w-full text-xs text-gray-200 bg-gray-950 border border-gray-700 rounded p-2 font-mono resize-none h-20 focus:outline-none focus:border-trade-accent/50"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handlePasteKnowledge}
                    disabled={!knowledgeText.trim()}
                    className="flex-1 text-[10px] font-mono py-1 bg-trade-accent/20 text-trade-accent border border-trade-accent/30 rounded hover:bg-trade-accent/30 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    SAVE SCRIPT
                  </button>
                  <label className="flex-1 text-[10px] font-mono py-1 bg-gray-800 text-gray-300 border border-gray-700 rounded hover:bg-gray-700 cursor-pointer text-center">
                    UPLOAD FILE
                    <input
                      type="file"
                      accept=".txt,.md,.json,.py,.js,.ts,.csv"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
