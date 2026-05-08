import { GoogleGenAI, Part } from '@google/genai';
import {
  AgentDefinition, AgentResult, AgentStatus, AgentTier,
  MultiAgentSession, AgentKnowledge, VideoKnowledge,
} from '../types';
import { ALL_AGENTS, AGENTS_BY_TIER, CRT_KNOWLEDGE_AGENT_IDS, PSYCH_KNOWLEDGE_AGENT_IDS, FOREX_KNOWLEDGE_AGENT_IDS } from '../agents/agentDefinitions';
import { CRT_MASTER_KNOWLEDGE, FOREX_MASTER_KNOWLEDGE, PSYCHOLOGY_MASTER_KNOWLEDGE, VIDEO_KNOWLEDGE_EXTRACTION_PROMPT } from '../agents/crtMasterKnowledge';

const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_API_KEY });

const KNOWLEDGE_DB_KEY  = 'apex_agent_knowledge';
const VIDEO_DB_KEY      = 'apex_video_knowledge';
const CONCURRENCY_LIMIT = 3;

// ─── Model routing ────────────────────────────────────────────────────────────
const MODEL_FLASH    = 'gemini-2.5-flash-preview-04-17';
const MODEL_STANDARD = 'gemini-2.5-flash-preview-04-17';
const MODEL_MASTER   = 'gemini-2.5-pro-preview-05-06';

function modelForAgent(agent: AgentDefinition): string {
  if (agent.modelTier === 'master') return MODEL_MASTER;
  if (agent.modelTier === 'standard') return MODEL_STANDARD;
  return MODEL_FLASH;
}

// ─── CRT Law — injected into every agent ─────────────────────────────────────
const CRT_LAW_PREAMBLE = `[APEX CANDLE TRADING LAW — BINDING ON ALL AGENTS]
You operate exclusively under Candle Range Theory (CRT). You are a CANDLE TRADER.
ABSOLUTE PROHIBITIONS — outputs that violate these are invalid:
❌ NO traditional chart patterns (no "head and shoulders", "double top", "triangle", "flag", "wedge")
❌ NO lagging indicators (no RSI, MACD, Bollinger Bands, Moving Averages, Stochastic, etc.)
❌ NO vague directional statements without CRT context
❌ NO trade setups that lack an identified C1 (range candle), C2 (manipulation/sweep), or C3 (expansion)
EVERY ANALYSIS MUST:
✅ Reference the CRT cycle stage: are we in C1 / C2 / C3 or between cycles?
✅ Name the specific candle or candle sequence forming the setup
✅ Identify which LIQUIDITY was swept (BSL/SSL/PDH/PDL/EQH/EQL) or is being targeted
✅ If no valid CRT setup exists → state NO_SETUP and describe what would form one
`;

// ─── Knowledge injection ──────────────────────────────────────────────────────
function buildSystemInstruction(agent: AgentDefinition, customKnowledge: string | null, videoKnowledge: string): string {
  const parts: string[] = [CRT_LAW_PREAMBLE, agent.systemInstruction];

  if (CRT_KNOWLEDGE_AGENT_IDS.has(agent.id)) {
    parts.push('\n\n[CRT MASTER KNOWLEDGE — YOUR FOUNDATION]\n' + CRT_MASTER_KNOWLEDGE);
  }
  if (PSYCH_KNOWLEDGE_AGENT_IDS.has(agent.id)) {
    parts.push('\n\n[TRADING PSYCHOLOGY MASTER KNOWLEDGE]\n' + PSYCHOLOGY_MASTER_KNOWLEDGE);
  }
  if (FOREX_KNOWLEDGE_AGENT_IDS.has(agent.id)) {
    parts.push('\n\n[FOREX MASTER KNOWLEDGE]\n' + FOREX_MASTER_KNOWLEDGE);
  }
  if (videoKnowledge) {
    parts.push('\n\n[VIDEO/SCRIPT KNOWLEDGE UPLOADED BY OPERATOR]\n' + videoKnowledge);
  }
  if (customKnowledge) {
    parts.push('\n\n[CUSTOM SCRIPT — OPERATOR UPLOADED]\n' + customKnowledge);
  }

  return parts.join('');
}

// ─── Knowledge Store ──────────────────────────────────────────────────────────
export class AgentKnowledgeStore {
  private store: Record<string, AgentKnowledge>;

  constructor() {
    const saved = localStorage.getItem(KNOWLEDGE_DB_KEY);
    this.store = saved ? JSON.parse(saved) : {};
  }

  private save() { localStorage.setItem(KNOWLEDGE_DB_KEY, JSON.stringify(this.store)); }

  public setKnowledge(agentId: string, script: string, fileName?: string) {
    this.store[agentId] = { agentId, script, uploadedAt: new Date(), fileName };
    this.save();
  }
  public getKnowledge(agentId: string): AgentKnowledge | null { return this.store[agentId] || null; }
  public getAllKnowledge(): Record<string, AgentKnowledge> { return { ...this.store }; }
  public removeKnowledge(agentId: string) { delete this.store[agentId]; this.save(); }
  public clearAll() { this.store = {}; this.save(); }
}

// ─── Video Knowledge Store ────────────────────────────────────────────────────
export class VideoKnowledgeStore {
  private videos: VideoKnowledge[];

  constructor() {
    const saved = localStorage.getItem(VIDEO_DB_KEY);
    this.videos = saved ? JSON.parse(saved) : [];
  }

  private save() { localStorage.setItem(VIDEO_DB_KEY, JSON.stringify(this.videos)); }

  public getAll(): VideoKnowledge[] { return [...this.videos]; }

  public add(v: VideoKnowledge) {
    this.videos.unshift(v);
    if (this.videos.length > 20) this.videos = this.videos.slice(0, 20);
    this.save();
  }

  public remove(id: string) {
    this.videos = this.videos.filter(v => v.id !== id);
    this.save();
  }

  public clearAll() { this.videos = []; this.save(); }

  // Build combined knowledge string for all videos (injected into applicable agents)
  public buildCombinedKnowledge(): string {
    if (this.videos.length === 0) return '';
    return this.videos
      .map((v, i) => `[VIDEO ${i + 1}: ${v.fileName}]\n${v.extractedKnowledge}`)
      .join('\n\n---\n\n');
  }
}

export const agentKnowledgeStore = new AgentKnowledgeStore();
export const videoKnowledgeStore = new VideoKnowledgeStore();

// ─── Video Knowledge Extraction Pipeline ─────────────────────────────────────
export async function extractKnowledgeFromVideo(
  transcript: string,
  fileName: string
): Promise<VideoKnowledge> {
  const chat = ai.chats.create({
    model: MODEL_MASTER,
    config: {
      systemInstruction: VIDEO_KNOWLEDGE_EXTRACTION_PROMPT,
      temperature: 0.2,
    },
  });

  const result = await chat.sendMessage({
    message: `[VIDEO TRANSCRIPT / SCRIPT TO PROCESS]\nFile: ${fileName}\n\n${transcript}\n\n[END OF TRANSCRIPT]\n\nExtract all trading knowledge from the above according to your instructions.`,
  });

  const extracted = result.text || 'Knowledge extraction failed.';

  // Parse APPLICABLE_AGENTS from output
  const agentMatch = extracted.match(/## APPLICABLE_AGENTS\n([\s\S]*?)(?=##|$)/);
  const agentText = agentMatch?.[1] || '';
  const applicableAgents: string[] = [];
  if (agentText.includes('CRT')) applicableAgents.push(...Array.from(CRT_KNOWLEDGE_AGENT_IDS));
  if (agentText.includes('PSYCHOLOGY')) applicableAgents.push(...Array.from(PSYCH_KNOWLEDGE_AGENT_IDS));
  if (agentText.includes('ALL')) applicableAgents.push(...ALL_AGENTS.map(a => a.id));

  const knowledge: VideoKnowledge = {
    id: Date.now().toString(),
    fileName,
    rawTranscript: transcript,
    extractedKnowledge: extracted,
    applicableAgents: [...new Set(applicableAgents)],
    uploadedAt: new Date(),
  };

  videoKnowledgeStore.add(knowledge);
  return knowledge;
}

// ─── Context Builder ──────────────────────────────────────────────────────────
function buildTierContext(tier: AgentTier, results: Record<string, AgentResult>): string {
  const previousTiers = ([1, 2, 3, 4, 5] as AgentTier[]).filter(t => t < tier);
  if (previousTiers.length === 0) return '';

  const parts: string[] = ['[PRIOR TIER ANALYSIS — CONTEXT FOR YOUR SPECIALISATION]'];
  for (const prevTier of previousTiers) {
    for (const agent of (AGENTS_BY_TIER[prevTier] || [])) {
      const r = results[agent.id];
      if (r?.status === 'complete' && r.output) {
        parts.push(`\n[${agent.name.toUpperCase()} — T${prevTier}]\n${r.output}`);
      }
    }
  }
  return parts.join('\n');
}

// ─── Single Agent Runner ──────────────────────────────────────────────────────
async function runSingleAgent(
  agent: AgentDefinition,
  userInput: string,
  attachment: MultiAgentSession['attachment'],
  tierContext: string,
  customKnowledge: string | null,
  videoKnowledge: string,
): Promise<string> {
  const systemInstruction = buildSystemInstruction(agent, customKnowledge, videoKnowledge);

  const config: Record<string, unknown> = {
    systemInstruction,
    temperature: agent.modelTier === 'master' ? 0.4 : 0.3,
  };

  // Enable Google Search for agents flagged with useSearch
  if (agent.useSearch) {
    config.tools = [{ googleSearch: {} }];
  }

  const chat = ai.chats.create({
    model: modelForAgent(agent),
    config,
  });

  const parts: (string | Part)[] = [];

  if (attachment?.type === 'image') {
    const base64 = attachment.content.split(',')[1] || attachment.content;
    parts.push({ inlineData: { mimeType: attachment.mimeType, data: base64 } });
  } else if (attachment?.type === 'text') {
    parts.push(`[DATA FILE: "${attachment.fileName || 'document'}"]\n${attachment.content}\n[END DATA]`);
  }

  if (tierContext) parts.push(tierContext);

  parts.push(userInput || 'Analyse the provided chart/data according to your specialisation.');

  const message = parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : parts;
  const result = await chat.sendMessage({ message });
  return result.text || 'No output generated.';
}

// ─── Concurrency helper ───────────────────────────────────────────────────────
async function runWithConcurrency<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let index = 0;
  async function worker() {
    while (index < tasks.length) {
      const i = index++;
      results[i] = await tasks[i]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

// ─── Orchestrator ─────────────────────────────────────────────────────────────
export type AgentProgressCallback = (agentId: string, status: AgentStatus, output?: string, error?: string) => void;

export class MultiAgentOrchestrator {
  private activeSession: MultiAgentSession | null = null;
  private abortRequested = false;

  public abort() { this.abortRequested = true; }
  public getSession() { return this.activeSession; }

  public async runPipeline(
    userInput: string,
    attachment: MultiAgentSession['attachment'],
    onProgress: AgentProgressCallback,
    selectedAgentIds?: string[],
  ): Promise<MultiAgentSession> {
    this.abortRequested = false;

    const knowledgeScripts: Record<string, string> = {};
    for (const [id, k] of Object.entries(agentKnowledgeStore.getAllKnowledge())) {
      knowledgeScripts[id] = k.script;
    }
    const videoKnowledge = videoKnowledgeStore.buildCombinedKnowledge();

    const session: MultiAgentSession = {
      id: Date.now().toString(),
      status: 'running',
      input: userInput,
      attachment,
      results: {},
      currentTier: null,
      startedAt: new Date(),
      knowledgeScripts,
    };

    this.activeSession = session;

    const agentsToRun = selectedAgentIds
      ? ALL_AGENTS.filter(a => selectedAgentIds.includes(a.id))
      : ALL_AGENTS;

    for (const agent of agentsToRun) {
      session.results[agent.id] = { agentId: agent.id, agentName: agent.name, tier: agent.tier, status: 'pending', output: '' };
      onProgress(agent.id, 'pending');
    }

    for (const tier of [1, 2, 3, 4, 5, 6, 7] as AgentTier[]) {
      if (this.abortRequested) break;

      session.currentTier = tier;
      const tierAgents = (AGENTS_BY_TIER[tier] || []).filter(a => agentsToRun.some(r => r.id === a.id));
      if (tierAgents.length === 0) continue;

      const tierContext = buildTierContext(tier, session.results);

      // Tier 7 (Professional Debate) runs SEQUENTIALLY — each agent reads the prior debate
      if (tier === 7) {
        let debateTranscript = '';
        for (const agent of tierAgents) {
          if (this.abortRequested) break;
          session.results[agent.id] = { ...session.results[agent.id], status: 'running', startedAt: new Date() };
          onProgress(agent.id, 'running');
          try {
            const debateInput = debateTranscript
              ? `${userInput}\n\n[PROFESSIONAL DESK DEBATE — IN PROGRESS]\n${debateTranscript}\n[YOUR TURN — respond as ${agent.name}]`
              : userInput;
            const output = await runSingleAgent(
              agent, debateInput, attachment, tierContext,
              knowledgeScripts[agent.id] || null, videoKnowledge,
            );
            debateTranscript += `\n\n[${agent.name.toUpperCase()}]\n${output}`;
            session.results[agent.id] = { ...session.results[agent.id], status: 'complete', output, completedAt: new Date() };
            onProgress(agent.id, 'complete', output);
          } catch (err) {
            const error = err instanceof Error ? err.message : 'Unknown error';
            session.results[agent.id] = { ...session.results[agent.id], status: 'error', error, completedAt: new Date() };
            onProgress(agent.id, 'error', undefined, error);
          }
        }
        continue;
      }

      const tasks = tierAgents.map(agent => async () => {
        if (this.abortRequested) return;

        session.results[agent.id] = { ...session.results[agent.id], status: 'running', startedAt: new Date() };
        onProgress(agent.id, 'running');

        try {
          const output = await runSingleAgent(
            agent, userInput, attachment, tierContext,
            knowledgeScripts[agent.id] || null, videoKnowledge,
          );
          session.results[agent.id] = { ...session.results[agent.id], status: 'complete', output, completedAt: new Date() };
          onProgress(agent.id, 'complete', output);
        } catch (err) {
          const error = err instanceof Error ? err.message : 'Unknown error';
          session.results[agent.id] = { ...session.results[agent.id], status: 'error', error, completedAt: new Date() };
          onProgress(agent.id, 'error', undefined, error);
        }
      });

      await runWithConcurrency(tasks, CONCURRENCY_LIMIT);
    }

    session.status = this.abortRequested ? 'error' : 'complete';
    session.completedAt = new Date();
    session.currentTier = null;

    // Use Chairman verdict as the final word if available, otherwise apex_verdict
    const chairman = session.results['debate_chairman'];
    const apexVerdict = session.results['apex_verdict'];
    if (chairman?.status === 'complete') {
      session.finalVerdict = chairman.output;
    } else if (apexVerdict?.status === 'complete') {
      session.finalVerdict = apexVerdict.output;
    }

    this.activeSession = session;
    return session;
  }
}

export const multiAgentOrchestrator = new MultiAgentOrchestrator();
