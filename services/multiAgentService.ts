import { GoogleGenAI, Part } from '@google/genai';
import {
  AgentDefinition,
  AgentResult,
  AgentStatus,
  AgentTier,
  MultiAgentSession,
  AgentKnowledge,
} from '../types';
import { ALL_AGENTS, AGENTS_BY_TIER } from '../agents/agentDefinitions';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const KNOWLEDGE_DB_KEY = 'apex_agent_knowledge';
const CONCURRENCY_LIMIT = 4; // max simultaneous API calls per tier

// ─── Knowledge Store ──────────────────────────────────────────────────────────

export class AgentKnowledgeStore {
  private store: Record<string, AgentKnowledge>;

  constructor() {
    const saved = localStorage.getItem(KNOWLEDGE_DB_KEY);
    this.store = saved ? JSON.parse(saved) : {};
  }

  private save() {
    localStorage.setItem(KNOWLEDGE_DB_KEY, JSON.stringify(this.store));
  }

  public setKnowledge(agentId: string, script: string, fileName?: string) {
    this.store[agentId] = {
      agentId,
      script,
      uploadedAt: new Date(),
      fileName,
    };
    this.save();
  }

  public getKnowledge(agentId: string): AgentKnowledge | null {
    return this.store[agentId] || null;
  }

  public getAllKnowledge(): Record<string, AgentKnowledge> {
    return { ...this.store };
  }

  public removeKnowledge(agentId: string) {
    delete this.store[agentId];
    this.save();
  }

  public clearAll() {
    this.store = {};
    this.save();
  }
}

export const agentKnowledgeStore = new AgentKnowledgeStore();

// ─── Context Builder ──────────────────────────────────────────────────────────

function buildTierContext(
  tier: AgentTier,
  results: Record<string, AgentResult>
): string {
  const previousTiers = [1, 2, 3, 4, 5].filter((t) => t < tier) as AgentTier[];
  if (previousTiers.length === 0) return '';

  const contextParts: string[] = ['[PRIOR ANALYSIS CONTEXT FROM SPECIALIST AGENTS]'];

  for (const prevTier of previousTiers) {
    const tierAgents = AGENTS_BY_TIER[prevTier] || [];
    for (const agent of tierAgents) {
      const result = results[agent.id];
      if (result?.status === 'complete' && result.output) {
        contextParts.push(`\n[${agent.name.toUpperCase()}]\n${result.output}`);
      }
    }
  }

  return contextParts.join('\n');
}

// ─── Single Agent Runner ──────────────────────────────────────────────────────

async function runSingleAgent(
  agent: AgentDefinition,
  userInput: string,
  attachment: MultiAgentSession['attachment'],
  tierContext: string,
  customKnowledge: string | null
): Promise<string> {
  const systemInstruction = customKnowledge
    ? `${agent.systemInstruction}\n\n[CUSTOM KNOWLEDGE INJECTED BY OPERATOR]\n${customKnowledge}`
    : agent.systemInstruction;

  const chat = ai.chats.create({
    model: 'gemini-2.5-flash-preview-04-17',
    config: {
      systemInstruction,
      temperature: 0.3,
    },
  });

  const parts: (string | Part)[] = [];

  // Inject chart/image if provided
  if (attachment?.type === 'image') {
    const base64Data = attachment.content.split(',')[1] || attachment.content;
    parts.push({
      inlineData: {
        mimeType: attachment.mimeType,
        data: base64Data,
      },
    });
  } else if (attachment?.type === 'text') {
    parts.push(
      `[DATA FILE: "${attachment.fileName || 'document'}"]\n${attachment.content}\n[END DATA]`
    );
  }

  // Inject prior tier context
  if (tierContext) {
    parts.push(tierContext);
  }

  // User's original query
  const query = userInput || 'Analyze the provided chart/data according to your specialization.';
  parts.push(query);

  const message =
    parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : parts;

  const result = await chat.sendMessage({ message });
  return result.text || 'No output generated.';
}

// ─── Concurrency Helper ───────────────────────────────────────────────────────

async function runWithConcurrency<T>(
  tasks: (() => Promise<T>)[],
  limit: number
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let index = 0;

  async function worker() {
    while (index < tasks.length) {
      const current = index++;
      results[current] = await tasks[current]();
    }
  }

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () =>
    worker()
  );
  await Promise.all(workers);
  return results;
}

// ─── Multi-Agent Orchestrator ─────────────────────────────────────────────────

export type AgentProgressCallback = (agentId: string, status: AgentStatus, output?: string, error?: string) => void;

export class MultiAgentOrchestrator {
  private activeSession: MultiAgentSession | null = null;
  private abortRequested = false;

  public abort() {
    this.abortRequested = true;
  }

  public getSession(): MultiAgentSession | null {
    return this.activeSession;
  }

  public async runPipeline(
    userInput: string,
    attachment: MultiAgentSession['attachment'],
    onProgress: AgentProgressCallback,
    selectedAgentIds?: string[] // if provided, only run these agents
  ): Promise<MultiAgentSession> {
    this.abortRequested = false;

    const sessionId = Date.now().toString();
    const knowledgeScripts: Record<string, string> = {};
    const allKnowledge = agentKnowledgeStore.getAllKnowledge();
    for (const [id, k] of Object.entries(allKnowledge)) {
      knowledgeScripts[id] = k.script;
    }

    const session: MultiAgentSession = {
      id: sessionId,
      status: 'running',
      input: userInput,
      attachment,
      results: {},
      currentTier: null,
      startedAt: new Date(),
      knowledgeScripts,
    };

    this.activeSession = session;

    // Initialize all agent results as pending
    const agentsToRun = selectedAgentIds
      ? ALL_AGENTS.filter((a) => selectedAgentIds.includes(a.id))
      : ALL_AGENTS;

    for (const agent of agentsToRun) {
      session.results[agent.id] = {
        agentId: agent.id,
        agentName: agent.name,
        tier: agent.tier,
        status: 'pending',
        output: '',
      };
      onProgress(agent.id, 'pending');
    }

    // Run tier by tier
    const tiers: AgentTier[] = [1, 2, 3, 4, 5, 6];

    for (const tier of tiers) {
      if (this.abortRequested) break;

      session.currentTier = tier;
      const tierAgents = (AGENTS_BY_TIER[tier] || []).filter((a) =>
        agentsToRun.some((r) => r.id === a.id)
      );

      if (tierAgents.length === 0) continue;

      const tierContext = buildTierContext(tier, session.results);

      const tasks = tierAgents.map((agent) => async () => {
        if (this.abortRequested) return;

        // Mark as running
        session.results[agent.id] = {
          ...session.results[agent.id],
          status: 'running',
          startedAt: new Date(),
        };
        onProgress(agent.id, 'running');

        try {
          const customKnowledge = knowledgeScripts[agent.id] || null;
          const output = await runSingleAgent(
            agent,
            userInput,
            attachment,
            tierContext,
            customKnowledge
          );

          session.results[agent.id] = {
            ...session.results[agent.id],
            status: 'complete',
            output,
            completedAt: new Date(),
          };
          onProgress(agent.id, 'complete', output);
        } catch (err) {
          const errorMsg = err instanceof Error ? err.message : 'Unknown error';
          session.results[agent.id] = {
            ...session.results[agent.id],
            status: 'error',
            error: errorMsg,
            completedAt: new Date(),
          };
          onProgress(agent.id, 'error', undefined, errorMsg);
        }
      });

      await runWithConcurrency(tasks, CONCURRENCY_LIMIT);
    }

    // Finalize session
    session.status = this.abortRequested ? 'error' : 'complete';
    session.completedAt = new Date();
    session.currentTier = null;

    // Extract final verdict from apex_verdict agent
    const verdictResult = session.results['apex_verdict'];
    if (verdictResult?.status === 'complete') {
      session.finalVerdict = verdictResult.output;
    }

    this.activeSession = session;
    return session;
  }
}

export const multiAgentOrchestrator = new MultiAgentOrchestrator();
