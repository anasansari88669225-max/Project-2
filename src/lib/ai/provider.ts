/**
 * SmartSupport AI - AI provider implementation.
 *
 * HOW TO CONNECT GEMINI:
 *   1. Add your key to .env:            GEMINI_API_KEY=your_key_here
 *   2. Optionally pick a model:          GEMINI_MODEL=gemini-2.0-flash
 *   3. Restart the dev server.          bun run dev
 * The factory below automatically switches from the placeholder to the
 * Gemini provider once the key is present. Nothing else changes.
 *
 * SECURITY: everything in this file runs SERVER-SIDE only. The API key is
 * read from the environment and never sent to the browser. All AI calls
 * are made from API routes through this module.
 *
 * Placeholder behaviour (no key configured): it never pretends to be AI.
 * It performs an honest, deterministic FAQ keyword match against the
 * business's saved FAQ entries, and otherwise tells the customer the
 * assistant is not connected yet.
 */

import { buildSystemPrompt } from "./prompts";
import {
  AIProviderError,
  type AIProvider,
  type FAQEntry,
  type GenerateReplyInput,
  type GenerateReplyResult,
} from "./types";

/* ------------------------------------------------------------------ */
/* Deterministic FAQ keyword matching (used by the placeholder only)  */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "can", "could", "do", "does",
  "for", "from", "had", "has", "have", "how", "i", "if", "in", "is", "it",
  "its", "me", "my", "of", "on", "or", "our", "so", "that", "the", "their",
  "them", "there", "they", "this", "to", "us", "was", "we", "what", "when",
  "where", "which", "who", "why", "will", "with", "would", "you", "your",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

interface FaqMatch {
  faq: FAQEntry;
  score: number;
}

/** Best-effort keyword overlap between the customer message and stored FAQs. */
export function findFaqMatch(query: string, faqs: FAQEntry[]): FaqMatch | null {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0 || faqs.length === 0) return null;

  let best: FaqMatch | null = null;
  for (const faq of faqs) {
    const questionTokens = new Set(tokenize(faq.question));
    const answerTokens = new Set(tokenize(faq.answer));
    let score = 0;
    for (const token of queryTokens) {
      if (questionTokens.has(token)) score += 2;
      else if (answerTokens.has(token)) score += 1;
    }
    if (score > (best?.score ?? 0)) best = { faq, score };
  }

  // Require meaningful overlap: at least two keyword hits, with real
  // keyword weight, before trusting an FAQ match.
  if (best && best.score >= 3) return best;
  return null;
}

/* ------------------------------------------------------------------ */
/* Placeholder provider (no API key configured)                       */
/* ------------------------------------------------------------------ */

class PlaceholderProvider implements AIProvider {
  readonly id = "placeholder" as const;
  readonly label = "Not configured (placeholder)";
  readonly configured = false;

  async generateReply(input: GenerateReplyInput): Promise<GenerateReplyResult> {
    const lastCustomerMessage = [...input.messages]
      .reverse()
      .find((message) => message.role === "user")?.content;

    const match = lastCustomerMessage
      ? findFaqMatch(lastCustomerMessage, input.context.faqs)
      : null;

    if (match) {
      // Deterministic match from the business's stored FAQ database.
      return {
        reply: match.faq.answer,
        provider: this.id,
        providerLabel: this.label,
        configured: false,
        source: "faq",
        note: "Matched deterministically from the stored FAQ database (no AI involved).",
      };
    }

    const suggestions = input.context.faqs.slice(0, 3);
    const topicList = suggestions.length
      ? `Here are a few topics I can already help with:\n${suggestions
          .map((faq) => `- ${faq.question}`)
          .join("\n")}`
      : "This business has not added any FAQ entries yet.";

    return {
      reply:
        "Thanks for reaching out! I do not have an AI provider connected yet, so I can only answer questions that match this business's saved FAQ entries.\n\n" +
        `${topicList}\n\n` +
        "Your message has been saved for the team to review in the dashboard. If you would like a person to follow up, just tap \"Human support\" below and we will get back to you.",
      provider: this.id,
      providerLabel: this.label,
      configured: false,
      source: "placeholder",
      note: "No AI provider is configured. Set GEMINI_API_KEY in .env to enable real AI replies.",
    };
  }
}

/* ------------------------------------------------------------------ */
/* Gemini provider (active once GEMINI_API_KEY is present)            */
/* ------------------------------------------------------------------ */

const DEFAULT_MODEL = "gemini-2.0-flash";

function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

interface GeminiResponsePart {
  text?: string;
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: GeminiResponsePart[] };
    finishReason?: string;
  }[];
  error?: { message?: string };
}

class GeminiProvider implements AIProvider {
  readonly id = "gemini" as const;
  readonly configured = true;

  constructor(private readonly apiKey: string) {}

  get label(): string {
    return `Google Gemini (${geminiModel()})`;
  }

  async generateReply(input: GenerateReplyInput): Promise<GenerateReplyResult> {
    const systemPrompt = buildSystemPrompt(input.context);

    // Map internal roles to Gemini roles ("user" / "model").
    const contents = input.messages.map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }));

    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel()}:generateContent` +
      `?key=${encodeURIComponent(this.apiKey)}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 512,
          },
        }),
      });
    } catch (error) {
      throw new AIProviderError(
        `Could not reach the Gemini API: ${error instanceof Error ? error.message : "network error"}`
      );
    }

    if (!response.ok) {
      let detail = `${response.status} ${response.statusText}`;
      try {
        const body = (await response.json()) as GeminiResponse;
        if (body.error?.message) detail = body.error.message;
      } catch {
        // keep HTTP status detail
      }
      throw new AIProviderError(`Gemini API request failed: ${detail}`, response.status);
    }

    let data: GeminiResponse;
    try {
      data = (await response.json()) as GeminiResponse;
    } catch {
      throw new AIProviderError("Gemini API returned an unreadable response body.");
    }

    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!text) {
      throw new AIProviderError(
        `Gemini returned an empty response (finishReason: ${data.candidates?.[0]?.finishReason ?? "unknown"}).`
      );
    }

    return {
      reply: text,
      provider: this.id,
      providerLabel: this.label,
      configured: true,
      source: "ai",
    };
  }
}

/* ------------------------------------------------------------------ */
/* Provider factory - the single point apps use                       */
/* ------------------------------------------------------------------ */

let cachedProvider: AIProvider | null = null;

/**
 * Returns the active AI provider.
 * - GEMINI_API_KEY set  -> GeminiProvider (server-side calls only)
 * - otherwise            -> PlaceholderProvider (honest, no faked AI)
 */
export function getAIProvider(): AIProvider {
  if (cachedProvider) return cachedProvider;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  cachedProvider = apiKey ? new GeminiProvider(apiKey) : new PlaceholderProvider();
  return cachedProvider;
}

export function isAIConfigured(): boolean {
  return getAIProvider().configured;
}
