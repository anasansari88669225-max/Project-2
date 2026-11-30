/**
 * SmartSupport AI - AI provider implementation.
 *
 * IMPORTANT: There is NO external AI API integration in this file.
 * The active provider is a MOCK RESPONSE PROVIDER - clearly labeled,
 * deterministic, and honest. It never pretends to be real AI.
 *
 * HOW TO INTEGRATE A REAL AI PROVIDER LATER (architecture is ready):
 *   - Implement the `AIProvider` interface from ./types (one class,
 *     one `generateReply` method).
 *   - Instantiate it inside `getAIProvider()` below.
 *   - Nothing else in the app needs to change: every route and component
 *     already goes through this module, server-side only.
 *
 * Mock provider behaviour (current):
 *   1. Deterministic keyword match against the business's saved FAQ
 *      entries -> answers with the stored FAQ answer.
 *   2. Otherwise -> an honest "mock provider" reply that lists FAQ
 *      topics and explains no real AI is connected yet.
 */

import {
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

const MOCK_PROVIDER_LABEL = "Mock response provider (temporary — no external AI connected)";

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
      note: "Mock response provider is active. A real AI provider can be integrated in src/lib/ai/provider.ts without touching any other code.",
    };
  }
}

/* ------------------------------------------------------------------ */
/* Provider factory - the single point apps use                        */
/* ------------------------------------------------------------------ */

let cachedProvider: AIProvider | null = null;

/**
 * Returns the active AI provider.
 * Currently ALWAYS the MockResponseProvider - no external AI API is
 * integrated anywhere in this application. Swap in a real provider class
 * here when you are ready; the rest of the app needs zero changes.
 */
export function getAIProvider(): AIProvider {
  if (!cachedProvider) {
    cachedProvider = new MockResponseProvider();
  }
  return cachedProvider;
}

export function isAIConfigured(): boolean {
  return getAIProvider().configured;
}
