import React, { useState, useCallback, useRef, useEffect } from 'react';
import { AgentResult, AgentStatus, MultiAgentSession, AgentKnowledge } from '../types';
import { ALL_AGENTS, AGENTS_BY_TIER, TIER_NAMES, TIER_DESCRIPTIONS } from '../agents/agentDefinitions';
import { multiAgentOrchestrator, agentKnowledgeStore } from '../services/multiAgentService';
import { AgentCard } from './AgentCard';
import { VideoKnowledgeIngestor } from './VideoKnowledgeIngestor';
import { IconSend, IconUpload, IconX, IconCpu } from './Icons';
import { Loader } from './Loader';

interface MultiAgentPanelProps {
  onNotification: (type: 'info' | 'success' | 'warning' | 'error', title: string, message: string) => void;
}

const TIERS = [1, 2, 3, 4, 5, 6, 7] as const;

const DEBATE_AGENT_COLORS: Record<string, string> = {
  debate_bull:     'border-emerald-500/40 bg-emerald-500/5',
  debate_bear:     'border-red-500/40 bg-red-500/5',
  debate_crt:      'border-cyan-500/40 bg-cyan-500/5',
  debate_risk:     'border-orange-500/40 bg-orange-500/5',
  debate_chairman: 'border-trade-accent/60 bg-trade-accent/10',
};

const DEBATE_NAME_COLORS: Record<string, string> = {
  debate_bull:     'text-emerald-400',
  debate_bear:     'text-red-400',
  debate_crt:      'text-cyan-400',
  debate_risk:     'text-orange-400',
  debate_chairman: 'text-trade-accent',
};

export const MultiAgentPanel: React.FC<MultiAgentPanelProps> = ({ onNotification }) => {
  const [session, setSession] = useState<MultiAgentSession | null>(null);
  const [agentResults, setAgentResults] = useState<Record<string, AgentResult>>({});
  const [isRunning, setIsRunning] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [attachment, setAttachment] = useState<{ type: 'image' | 'text'; content: string; mimeType: string; fileName?: string } | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [knowledge, setKnowledge] = useState<Record<string, AgentKnowledge>>({});
  const [activeTierView, setActiveTierView] = useState<number>(1);
  const [selectedView, setSelectedView] = useState<'grid' | 'verdict' | 'knowledge' | 'debate'>('grid');
  const [completedCount, setCompletedCount] = useState(0);
  const [currentTier, setCurrentTier] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);

  // Load knowledge on mount
  useEffect(() => {
    setKnowledge(agentKnowledgeStore.getAllKnowledge());
  }, []);

  const handleUploadKnowledge = useCallback((agentId: string, script: string, fileName: string) => {
    agentKnowledgeStore.setKnowledge(agentId, script, fileName);
    setKnowledge(agentKnowledgeStore.getAllKnowledge());
    onNotification('success', 'Knowledge Uploaded', `Script loaded for ${ALL_AGENTS.find(a => a.id === agentId)?.name}`);
  }, [onNotification]);

  const handleRemoveKnowledge = useCallback((agentId: string) => {
    agentKnowledgeStore.removeKnowledge(agentId);
    setKnowledge(agentKnowledgeStore.getAllKnowledge());
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    if (file.type.startsWith('image/')) {
      reader.onload = (ev) => {
        const result = ev.target?.result as string;
        setPreviewImage(result);
        setAttachment({ type: 'image', content: result, mimeType: file.type, fileName: file.name });
        onNotification('info', 'Chart Attached', `${file.name} ready for multi-agent analysis.`);
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = (ev) => {
        const result = ev.target?.result as string;
        setAttachment({ type: 'text', content: result, mimeType: file.type || 'text/plain', fileName: file.name });
        onNotification('info', 'Data File Attached', `${file.name} loaded for analysis.`);
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const handleLaunch = useCallback(async () => {
    if ((!inputValue.trim() && !attachment) || isRunning) return;

    const initialResults: Record<string, AgentResult> = {};
    for (const agent of ALL_AGENTS) {
      initialResults[agent.id] = {
        agentId: agent.id,
        agentName: agent.name,
        tier: agent.tier,
        status: 'pending',
        output: '',
      };
    }

    setAgentResults(initialResults);
    setCompletedCount(0);
    setCurrentTier(1);
    setIsRunning(true);
    setSelectedView('grid');
    setActiveTierView(1);

    onNotification('info', 'Multi-Agent Pipeline Launched', `60 specialist agents activating. Stand by for deep analysis.`);

    try {
      const finalSession = await multiAgentOrchestrator.runPipeline(
        inputValue,
        attachment || undefined,
        (agentId: string, status: AgentStatus, output?: string, error?: string) => {
          setAgentResults((prev) => {
            const agent = ALL_AGENTS.find((a) => a.id === agentId);
            const updated = {
              ...prev,
              [agentId]: {
                agentId,
                agentName: agent?.name || agentId,
                tier: agent?.tier || 1,
                status,
                output: output || prev[agentId]?.output || '',
                error,
                startedAt: status === 'running' ? new Date() : prev[agentId]?.startedAt,
                completedAt: (status === 'complete' || status === 'error') ? new Date() : prev[agentId]?.completedAt,
              },
            };
            return updated;
          });

          if (status === 'complete') {
            setCompletedCount((c) => c + 1);
          }

          // Update active tier when a running agent is detected
          if (status === 'running') {
            const agent = ALL_AGENTS.find((a) => a.id === agentId);
            if (agent) {
              setCurrentTier(agent.tier);
              setActiveTierView(agent.tier);
              // Auto-switch to debate view when tier 7 starts
              if (agent.tier === 7) {
                setSelectedView('debate');
              }
            }
          }
        }
      );

      setSession(finalSession);
      setIsRunning(false);
      setCurrentTier(null);
      onNotification('success', 'Analysis Complete', '65 agents complete. Professional debate + Chairman verdict ready.');

      // Auto-switch to debate board
      setTimeout(() => setSelectedView('debate'), 500);
    } catch (err) {
      setIsRunning(false);
      setCurrentTier(null);
      onNotification('error', 'Pipeline Error', 'Multi-agent pipeline encountered an error.');
    }
  }, [inputValue, attachment, isRunning, onNotification]);

  const handleAbort = useCallback(() => {
    multiAgentOrchestrator.abort();
    setIsRunning(false);
    setCurrentTier(null);
    onNotification('warning', 'Pipeline Aborted', 'Analysis stopped by operator.');
  }, [onNotification]);

  const totalAgents = ALL_AGENTS.length;
  const progressPct = totalAgents > 0 ? Math.round((completedCount / totalAgents) * 100) : 0;

  const tierCompletedCount = (tier: number) =>
    AGENTS_BY_TIER[tier]?.filter((a) => agentResults[a.id]?.status === 'complete').length ?? 0;

  const tierTotalCount = (tier: number) => AGENTS_BY_TIER[tier]?.length ?? 0;

  const tierStatus = (tier: number): 'idle' | 'active' | 'done' => {
    if (!isRunning && completedCount === 0) return 'idle';
    const agents = AGENTS_BY_TIER[tier] || [];
    const allDone = agents.every((a) => agentResults[a.id]?.status === 'complete' || agentResults[a.id]?.status === 'error');
    if (allDone && agents.length > 0) return 'done';
    if (currentTier === tier) return 'active';
    return 'idle';
  };

  return (
    <div className="flex-1 flex flex-col bg-gray-950 overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 border-b border-gray-800 px-6 py-4 bg-gray-900/50">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <IconCpu className="text-trade-accent w-5 h-5" />
              APEX 65-AGENT INTELLIGENCE SYSTEM
            </h2>
            <p className="text-xs text-gray-500 font-mono mt-0.5">
              7 tiers · 65 specialist agents · professional debate board · CRT-only analysis
            </p>
          </div>

          {/* Progress badge */}
          {(isRunning || completedCount > 0) && (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs text-gray-400 font-mono">
                  {completedCount}/{totalAgents} agents
                </div>
                <div className="text-sm font-bold text-trade-accent">{progressPct}%</div>
              </div>
              <div className="w-24 h-2 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-trade-accent rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              {isRunning && (
                <button
                  onClick={handleAbort}
                  className="text-xs text-red-400 border border-red-500/30 hover:border-red-500/60 px-3 py-1 rounded font-mono transition-colors"
                >
                  ABORT
                </button>
              )}
            </div>
          )}
        </div>

        {/* Tier pipeline visualization */}
        <div className="flex items-center gap-1 mt-4 overflow-x-auto pb-1">
          {TIERS.map((tier, idx) => {
            const ts = tierStatus(tier);
            const done = tierCompletedCount(tier);
            const total = tierTotalCount(tier);
            return (
              <React.Fragment key={tier}>
                <button
                  onClick={() => setActiveTierView(tier)}
                  className={`flex-shrink-0 px-3 py-1.5 rounded text-xs font-mono transition-all border ${
                    activeTierView === tier
                      ? 'border-trade-accent/60 bg-trade-accent/10 text-trade-accent'
                      : ts === 'active'
                      ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-400 animate-pulse'
                      : ts === 'done'
                      ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400'
                      : 'border-gray-800 text-gray-500 hover:text-gray-300 hover:border-gray-700'
                  }`}
                >
                  <div className="font-bold">T{tier}</div>
                  <div className="text-[9px] opacity-80">{TIER_NAMES[tier]}</div>
                  {(isRunning || completedCount > 0) && (
                    <div className="text-[9px] mt-0.5 opacity-70">{done}/{total}</div>
                  )}
                </button>
                {idx < TIERS.length - 1 && (
                  <div className={`w-4 h-px flex-shrink-0 ${ts === 'done' ? 'bg-emerald-500/50' : 'bg-gray-700'}`} />
                )}
              </React.Fragment>
            );
          })}

          {/* View toggle */}
          <div className="ml-auto flex-shrink-0 flex gap-px border border-gray-800 rounded overflow-hidden">
            <button
              onClick={() => setSelectedView('grid')}
              className={`px-2.5 py-1.5 text-xs font-mono transition-colors ${selectedView === 'grid' ? 'bg-trade-accent/20 text-trade-accent' : 'text-gray-500 hover:text-gray-300'}`}
            >
              AGENTS
            </button>
            <button
              onClick={() => setSelectedView('knowledge')}
              className={`px-2.5 py-1.5 text-xs font-mono transition-colors ${selectedView === 'knowledge' ? 'bg-trade-accent/20 text-trade-accent' : 'text-gray-500 hover:text-gray-300'}`}
            >
              🎬 KB
            </button>
            <button
              onClick={() => setSelectedView('debate')}
              disabled={!agentResults['debate_bull']?.output && !isRunning}
              className={`px-2.5 py-1.5 text-xs font-mono transition-colors disabled:opacity-40 ${selectedView === 'debate' ? 'bg-purple-500/20 text-purple-400' : 'text-gray-500 hover:text-gray-300'}`}
            >
              💬 DEBATE
            </button>
            <button
              onClick={() => setSelectedView('verdict')}
              disabled={!session?.finalVerdict}
              className={`px-2.5 py-1.5 text-xs font-mono transition-colors disabled:opacity-40 ${selectedView === 'verdict' ? 'bg-trade-accent/20 text-trade-accent' : 'text-gray-500 hover:text-gray-300'}`}
            >
              VERDICT
            </button>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {selectedView === 'knowledge' ? (
          /* ── KNOWLEDGE BASE VIEW ── */
          <div className="flex-1 overflow-y-auto p-4">
            <div className="max-w-2xl mx-auto">
              <VideoKnowledgeIngestor onNotification={onNotification} />

              <div className="mt-6 border-t border-gray-800 pt-4">
                <div className="text-xs font-bold text-gray-400 font-mono uppercase tracking-wider mb-1">
                  How It Works
                </div>
                <div className="space-y-2 text-xs text-gray-500 leading-relaxed">
                  <p>• Upload a <span className="text-gray-300">video transcript, trading script, or PDF text</span> — the APEX Master extracts all concepts.</p>
                  <p>• Knowledge is automatically distributed to the <span className="text-gray-300">most relevant agents</span> based on topic (CRT → CRT agents, psychology → psych agents, etc.).</p>
                  <p>• Each script becomes <span className="text-gray-300">permanent knowledge</span> — agents reference it on every future analysis.</p>
                  <p>• You can also add <span className="text-gray-300">per-agent custom scripts</span> by clicking any agent card and expanding the Knowledge section.</p>
                </div>
              </div>
            </div>
          </div>
        ) : selectedView === 'verdict' ? (
          /* ── VERDICT VIEW ── */
          <div className="flex-1 overflow-y-auto p-6" ref={verdictRef}>
            {session?.finalVerdict ? (
              <div className="max-w-3xl mx-auto space-y-4">
                <div className="flex items-center gap-2 mb-4">
                  <div className="h-8 w-8 bg-gradient-to-tr from-trade-accent to-blue-600 rounded flex items-center justify-center shadow-lg shadow-trade-accent/20">
                    <span className="text-lg">👁️</span>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">APEX CHAIRMAN VERDICT</div>
                    <div className="text-xs text-gray-500 font-mono">
                      65 agents · {session.completedAt ? new Date(session.completedAt).toLocaleTimeString() : ''}
                    </div>
                  </div>
                </div>
                <div className="bg-gray-900/80 border border-trade-accent/30 rounded-xl p-6 shadow-xl shadow-trade-accent/5">
                  <pre className="text-sm text-gray-200 whitespace-pre-wrap font-mono leading-relaxed">
                    {session.finalVerdict}
                  </pre>
                </div>

                {/* Per-tier summaries */}
                <div className="mt-6">
                  <div className="text-xs text-gray-500 font-mono uppercase tracking-widest mb-3">
                    All Agent Outputs by Tier
                  </div>
                  {TIERS.map((tier) => (
                    <details key={tier} className="mb-3 group">
                      <summary className="flex items-center gap-2 cursor-pointer px-3 py-2 bg-gray-900/50 border border-gray-800 rounded-lg hover:border-gray-700 transition-colors list-none">
                        <span className="text-xs font-mono text-trade-accent">T{tier}</span>
                        <span className="text-xs text-gray-300 font-semibold">{TIER_NAMES[tier]}</span>
                        <span className="text-xs text-gray-500 ml-auto">
                          {tierCompletedCount(tier)}/{tierTotalCount(tier)} complete
                        </span>
                        <span className="text-gray-600 text-xs">▼</span>
                      </summary>
                      <div className="mt-2 space-y-2 pl-4">
                        {(AGENTS_BY_TIER[tier] || []).map((agent) => {
                          const r = agentResults[agent.id];
                          if (!r?.output) return null;
                          return (
                            <div key={agent.id} className="bg-gray-900/40 border border-gray-800 rounded-lg p-3">
                              <div className="flex items-center gap-2 mb-2">
                                <span className="text-sm">{agent.icon}</span>
                                <span className="text-xs font-semibold text-gray-200">{agent.name}</span>
                              </div>
                              <pre className="text-xs text-gray-400 font-mono whitespace-pre-wrap leading-relaxed">
                                {r.output}
                              </pre>
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-3">
                <div className="text-4xl opacity-20">👁️</div>
                <div className="text-gray-500 text-sm">
                  {isRunning ? 'Analysis in progress...' : 'Run the pipeline to see the verdict'}
                </div>
                {isRunning && <Loader />}
              </div>
            )}
          </div>
        ) : selectedView === 'debate' ? (
          /* ── PROFESSIONAL DEBATE VIEW ── */
          <div className="flex-1 overflow-y-auto p-4 md:p-6">
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="text-center mb-6">
                <div className="text-xs font-mono text-gray-500 uppercase tracking-widest mb-1">Tier 7 — Professional Debate Board</div>
                <div className="text-xs text-gray-600">Each specialist argues their case. The Chairman delivers one binding decision.</div>
              </div>

              {(['debate_bull', 'debate_bear', 'debate_crt', 'debate_risk', 'debate_chairman'] as const).map((id) => {
                const agent = ALL_AGENTS.find(a => a.id === id);
                const result = agentResults[id];
                if (!agent) return null;

                const isChairman = id === 'debate_chairman';
                const colorClass = DEBATE_AGENT_COLORS[id] || 'border-gray-700 bg-gray-900/40';
                const nameColor = DEBATE_NAME_COLORS[id] || 'text-gray-300';

                return (
                  <div key={id} className={`border rounded-xl p-4 shadow-lg ${colorClass} ${isChairman ? 'shadow-trade-accent/10' : ''}`}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className={`text-2xl ${result?.status === 'running' ? 'animate-pulse' : ''}`}>{agent.icon}</div>
                      <div>
                        <div className={`text-sm font-bold ${nameColor}`}>{agent.name}</div>
                        <div className="text-[10px] text-gray-500 font-mono">{agent.role}</div>
                      </div>
                      {result?.status === 'running' && (
                        <div className="ml-auto flex items-center gap-1.5 text-xs text-yellow-400 font-mono animate-pulse">
                          <div className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-ping" />
                          SPEAKING...
                        </div>
                      )}
                      {result?.status === 'complete' && (
                        <div className="ml-auto text-[10px] text-emerald-400 font-mono">✓ DONE</div>
                      )}
                      {result?.status === 'pending' && (
                        <div className="ml-auto text-[10px] text-gray-600 font-mono">WAITING</div>
                      )}
                    </div>

                    {result?.output ? (
                      <div className={`text-sm leading-relaxed whitespace-pre-wrap ${isChairman ? 'text-gray-100 font-medium' : 'text-gray-300'}`}>
                        {result.output}
                      </div>
                    ) : result?.status === 'running' ? (
                      <div className="space-y-2">
                        <div className="h-3 bg-gray-700/50 rounded animate-pulse w-3/4" />
                        <div className="h-3 bg-gray-700/50 rounded animate-pulse w-full" />
                        <div className="h-3 bg-gray-700/50 rounded animate-pulse w-2/3" />
                      </div>
                    ) : (
                      <div className="text-xs text-gray-600 italic">
                        {isRunning ? 'Waiting for their turn in the debate...' : 'Run the pipeline to see the debate.'}
                      </div>
                    )}
                  </div>
                );
              })}

              {!isRunning && !agentResults['debate_bull']?.output && (
                <div className="text-center py-12 text-gray-600 text-sm">
                  Launch the 65-agent pipeline to see the professional debate board.
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ── AGENTS GRID VIEW ── */
          <div className="flex-1 overflow-y-auto p-4">
            {/* Tier description */}
            <div className="mb-3 px-1">
              <div className="text-xs font-bold text-gray-300 font-mono">
                TIER {activeTierView}: {TIER_NAMES[activeTierView]?.toUpperCase()}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">{TIER_DESCRIPTIONS[activeTierView]}</div>
            </div>

            {/* Agents grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-2">
              {(AGENTS_BY_TIER[activeTierView] || []).map((agent) => (
                <AgentCard
                  key={agent.id}
                  agent={agent}
                  result={agentResults[agent.id]}
                  knowledge={knowledge[agent.id] || null}
                  onUploadKnowledge={handleUploadKnowledge}
                  onRemoveKnowledge={handleRemoveKnowledge}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Input area */}
      <div className="flex-shrink-0 border-t border-gray-800 p-4 bg-gray-900/50 backdrop-blur-md">
        <div className="max-w-4xl mx-auto">
          {/* Image preview */}
          {(previewImage || attachment) && (
            <div className="mb-3 relative inline-block">
              <div className="relative rounded-lg overflow-hidden border border-trade-accent shadow-lg group bg-gray-900">
                {previewImage ? (
                  <img src={previewImage} alt="Chart" className="h-20 w-auto object-cover opacity-80 group-hover:opacity-100" />
                ) : (
                  <div className="h-20 w-28 flex flex-col items-center justify-center p-2 text-center">
                    <IconUpload className="w-6 h-6 text-trade-accent mb-1" />
                    <span className="text-[10px] text-gray-300 truncate w-full">{attachment?.fileName}</span>
                  </div>
                )}
                <button
                  onClick={() => { setPreviewImage(null); setAttachment(null); }}
                  className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-0.5 hover:bg-red-500 transition-colors"
                >
                  <IconX className="h-3 w-3" />
                </button>
              </div>
              <div className="text-[10px] text-trade-accent mt-1 font-mono">
                {previewImage ? 'Chart' : 'File'} attached — all 65 agents will analyze this
              </div>
            </div>
          )}

          <div className="flex items-end gap-2 bg-gray-950 p-2 rounded-xl border border-gray-800 shadow-inner focus-within:border-trade-accent/50 transition-all">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-2.5 text-gray-400 hover:text-trade-accent hover:bg-gray-900 rounded-lg transition-colors"
              title="Upload chart or data for all agents"
            >
              <IconUpload className="w-4 h-4" />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelect}
              className="hidden"
              accept="image/*,text/*,.csv,.json,.txt"
            />

            <textarea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleLaunch();
                }
              }}
              placeholder="Give all 60 agents a question or task to analyze..."
              className="flex-1 bg-transparent text-gray-100 placeholder-gray-500 focus:outline-none resize-none py-2.5 max-h-24 min-h-[40px] text-sm"
              rows={1}
              onInput={(e) => {
                const t = e.target as HTMLTextAreaElement;
                t.style.height = 'auto';
                t.style.height = `${Math.min(t.scrollHeight, 96)}px`;
              }}
            />

            <button
              onClick={handleLaunch}
              disabled={(!inputValue.trim() && !attachment) || isRunning}
              className={`
                p-2.5 rounded-lg flex items-center justify-center transition-all duration-200 flex-shrink-0
                ${(!inputValue.trim() && !attachment) || isRunning
                  ? 'bg-gray-800 text-gray-600 cursor-not-allowed'
                  : 'bg-trade-accent text-gray-950 hover:bg-cyan-400 shadow-lg shadow-cyan-500/20'}
              `}
              title="Launch all 60 agents"
            >
              {isRunning ? (
                <div className="w-4 h-4 border-2 border-gray-600 border-t-gray-400 rounded-full animate-spin" />
              ) : (
                <IconSend className="w-4 h-4" />
              )}
            </button>
          </div>

          <p className="text-center text-[10px] text-gray-600 mt-2 font-mono">
            {isRunning
              ? `Tier ${currentTier ?? '?'} active · ${completedCount}/${totalAgents} agents complete${(currentTier ?? 0) === 7 ? ' · 💬 Professional Debate in progress' : ''}`
              : `65 specialist agents ready · CRT-only analysis · Professional debate board · Upload chart or type a question`}
          </p>
        </div>
      </div>
    </div>
  );
};
