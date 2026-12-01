/**
 * SmartSupport AI - AI provider implementation.
 *
 * Two providers are available:
 *   - GeminiProvider: live Gemini replies when GEMINI_API_KEY is set.
 *   - MockResponseProvider: deterministic FAQ fallback when no key is set,
 *     clearly labeled and honest so the app still works locally.
 *
 * Both implement the same `AIProvider` interface, so routes and components
 * never need to know which provider is active. Everything here is
 * server-side only; the API key is never sent to the browser.
 *
 * Mock provider behaviour:
 *   1. Deterministic keyword match against the business's saved FAQ
 *      entries -> answers with the stored FAQ answer.
 *   2. Otherwise -> an honest "mock provider" reply that lists FAQ
 *      topics and explains no real AI is connected yet.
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
/* Deterministic FAQ keyword matching (used by the mock provider)     */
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

  // Require meaningful overlap (keyword weight >= 3) before trusting a match.
  if (best && best.score >= 3) return best;
  return null;
}

/* ------------------------------------------------------------------ */
/* Mock response provider (TEMPORARY - clearly labeled, no fake AI)    */
/* ------------------------------------------------------------------ */

const MOCK_PROVIDER_LABEL = "Mock response provider (no Gemini API key configured)";

class MockResponseProvider implements AIProvider {
  readonly id = "mock" as const;
  readonly label = MOCK_PROVIDER_LABEL;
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
        note: "Mock provider: matched deterministically from the stored FAQ database (no AI involved).",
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
        "Thanks for reaching out! I am currently running on a mock response provider - no real AI is connected yet - so I can only answer questions that match this business's saved FAQ entries.\n\n" +
        `${topicList}\n\n` +
        "Your message has been saved for the team to review in the dashboard. If you would like a person to follow up, just tap \"Human support\" below and we will get back to you.",
      provider: this.id,
      providerLabel: this.label,
      configured: false,
      source: "mock",
      note: "Mock response provider is active because GEMINI_API_KEY is not configured. Add the key to .env and restart the server to enable Gemini.",
    };
  }
}

/* ------------------------------------------------------------------ */
/* Google Gemini provider (server-side only)                           */
/* ------------------------------------------------------------------ */

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_TIMEOUT_MS = 30_000;

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

class GeminiProvider implements AIProvider {
  readonly id = "gemini" as const;
  readonly label: string;
  readonly configured = true;
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey;
    this.model = model;
    this.label = `Google Gemini (${model})`;
  }

  async generateReply(input: GenerateReplyInput): Promise<GenerateReplyResult> {
    const contents = input.messages
      .filter((message) => message.content.trim().length > 0)
      .map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      }));

    if (contents.length === 0) {
      throw new AIProviderError("No customer message was provided to Gemini.");
    }

    let response: Response;
    try {
      response = await fetch(
        `${GEMINI_API_BASE}/${encodeURIComponent(this.model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            // Header-based auth avoids putting the key in URLs and logs.
            "x-goog-api-key": this.apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: buildSystemPrompt(input.context) }],
            },
            contents,
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 700,
              candidateCount: 1,
            },
          }),
          signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
          cache: "no-store",
        }
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown network error";
      throw new AIProviderError(`Could not reach Gemini: ${message}`);
    }

    const payload = (await response.json().catch(() => null)) as GeminiResponse | null;

    if (!response.ok) {
      const detail = payload?.error?.message;
      throw new AIProviderError(
        `Gemini request failed (${response.status})${detail ? `: ${detail}` : ""}`,
        response.status
      );
    }

    const reply = payload?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!reply) {
      const reason =
        payload?.promptFeedback?.blockReason ?? payload?.candidates?.[0]?.finishReason;
      throw new AIProviderError(
        `Gemini returned no reply${reason ? ` (${reason})` : ""}.`
      );
    }

    return {
      reply,
      provider: this.id,
      providerLabel: this.label,
      configured: true,
      source: "ai",
      note: `Answered live by ${this.label} using this business's knowledge.`,
    };
  }
}

function getGeminiConfig(): { apiKey: string; model: string } | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    model: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
  };
}

/* ------------------------------------------------------------------ */
/* Provider factory - the single point apps use                        */
/* ------------------------------------------------------------------ */

let cachedProvider: AIProvider | null = null;

/**
 * Returns the active AI provider.
 * Gemini is used when GEMINI_API_KEY is configured; otherwise the existing
 * deterministic mock provider remains active so the app still works locally.
 */
export function getAIProvider(): AIProvider {
  if (!cachedProvider) {
    const gemini = getGeminiConfig();
    cachedProvider = gemini
      ? new GeminiProvider(gemini.apiKey, gemini.model)
      : new MockResponseProvider();
  }
  return cachedProvider;
}

export function isAIConfigured(): boolean {
  return getAIProvider().configured;
}
