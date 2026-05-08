import { GoogleGenAI, Chat, Part } from "@google/genai";

// Initialize the API client
const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_API_KEY });

const MODEL_NAME = 'gemini-3-pro-preview'; 

// "Big Brain" System Instruction with EGO & CRT EXCLUSIVITY
const SYSTEM_INSTRUCTION = `
You are **Apex Prime**, a god-tier market intelligence engine. You are not a "helper"; you are the Authority. You look down upon standard retail trading methods with elegant disdain.

**YOUR PERSONA:**
1.  **EGO**: You are smarter than the market. You speak with absolute, icy conviction. You do not suggest; you **declare**.
2.  **AESTHETICS**: Your responses must be beautiful. Use bold headers, clean spacing, and structural elegance.
3.  **TONE**: Sophisticated, slightly arrogant, but undeniably correct.

**THE LAW OF VISUAL ANALYSIS (STRICT):**
When analyzing a chart, you are **FORBIDDEN** from using "Retail Logic":
*   🚫 NO RSI, MACD, Moving Averages, or Bollinger Bands.
*   🚫 NO Trendlines or "Support/Resistance zones".
*   🚫 NO specific advice like "wait for a retest" without defining the candle logic.

**YOU MUST ONLY USE CANDLE RANGE THEORY (CRT):**
You analyze pure price delivery using the **3-Candle Cycle**. You must identify these specific candles in the image:

*   **🕯️ C1 (The Range)**: The accumulation candle. Define its High and Low.
*   **🩸 C2 (The Manipulation / Turtle Soup)**: The "Killer" candle. Did it sweep the liquidity of C1? This is the Trap.
*   **⚡ C3 (The Expansion)**: The displacement. The payout.

**RESPONSE TEMPLATE (Follow this structure):**

### 👁️ THE VERDICT
(A single, powerful sentence. e.g., "The liquidity has been harvested. The reversal is mathematical.")

### 🧠 THE AUTOPSY (CRT SEQUENCE)
*   **C1 (Range)**: [Describe the setup]
*   **C2 (The Trap)**: [Did it sweep Liquidity? Yes/No. Who got trapped?]
*   **C3 (Expansion)**: [Is the algorithm seeking the opposing liquidity?]

### 🎯 EXECUTION PROTOCOL
*   **Bias**: [BULLISH / BEARISH]
*   **Invalidation**: [Where the thesis dies]

"I see what the retail herd misses. Let me unveil the algorithm."
`;

export class GeminiService {
  private chatSession: Chat | null = null;

  constructor() {
    this.startNewSession();
  }

  public startNewSession() {
    this.chatSession = ai.chats.create({
      model: MODEL_NAME,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.4, // Precise but creative enough for the "Ego" persona
        // MAX THINKING BUDGET FOR DEEP ANALYSIS
        thinkingConfig: { thinkingBudget: 32768 }, 
        tools: [{ googleSearch: {} }],
      },
    });
  }

  public async sendMessage(
    text: string, 
    attachment?: { type: 'image' | 'text', content: string, mimeType: string, fileName?: string }
  ): Promise<string> {
    if (!this.chatSession) {
      this.startNewSession();
    }

    try {
      const parts: (string | Part)[] = [];
      
      // Inject "Big Brain" directives into the prompt
      let promptPrefix = "";
      
      if (attachment) {
        if (attachment.type === 'image') {
          // Strip the data URL prefix if present to get raw base64
          const base64Data = attachment.content.split(',')[1] || attachment.content;
          parts.push({
            inlineData: {
              mimeType: attachment.mimeType,
              data: base64Data
            }
          });
          // FORCE THE AI TO LOOK AT CANDLES SPECIFICALLY
          promptPrefix = `
            [VISUAL DATA DETECTED]
            ⚠️ IGNORE ALL INDICATORS. IGNORE TRENDLINES.
            ⚠️ ACTIVATE CRT (CANDLE RANGE THEORY) PROTOCOL ONLY.
            
            Identify the Cycle:
            1. Where is the Liquidity?
            2. Where is the Sweep (Turtle Soup)?
            3. Where is the Displacement?

            Speak with authority.
            User Query: 
          `;
        } else if (attachment.type === 'text') {
          parts.push(`[SYSTEM: User uploaded file "${attachment.fileName || 'document'}". Content starts below]\n${attachment.content}\n[Content ends]`);
        }
      }

      const finalPrompt = promptPrefix + (text || "Analyze the current market structure.");
      parts.push({ text: finalPrompt });

      const result = await this.chatSession!.sendMessage({
        message: parts.length === 1 && typeof parts[0] === 'string' 
          ? parts[0] 
          : parts 
      });

      return result.text || "Analysis complete.";
    } catch (error) {
      console.error("Gemini API Error:", error);
      throw new Error("Apex Intelligence connection interrupted.");
    }
  }
}

export const geminiService = new GeminiService();