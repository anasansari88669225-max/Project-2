/**
 * SmartSupport AI - shared types for the AI integration layer.
 *
 * The application only ever talks to an `AIProvider` through these types,
 * so swapping Gemini for another vendor later means writing one new class
 * in provider.ts - nothing else in the app changes.
 */

/** Roles the AI layer understands when replaying a conversation. */
export interface AIChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface FAQEntry {
  question: string;
  answer: string;
}

export interface ArticleEntry {
  title: string;
  content: string;
  category?: string | null;
}

/**
 * Everything the AI is allowed to know about a business.
 * Built server-side from the database (see context.ts). The provider
 * must answer ONLY from this context and never invent business facts.
 */
export interface KnowledgeContext {
  businessName: string;
  description: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  timezone: string | null;
  businessHours: string | null; // JSON array: [{ day, hours }]
  welcomeMessage: string | null;
  shippingPolicy: string | null;
  returnPolicy: string | null;
  pricingInfo: string | null;
  customInstructions: string | null;
  faqs: FAQEntry[];
  articles: ArticleEntry[];
}

/** How a reply was produced - surfaced honestly in the UI. */
export type ReplySource = "ai" | "faq" | "placeholder";

export type ProviderId = "gemini" | "placeholder";

export interface GenerateReplyInput {
  /** Recent conversation history, oldest first, customer mapped to "user". */
  messages: AIChatMessage[];
  context: KnowledgeContext;
}

export interface GenerateReplyResult {
  reply: string;
  provider: ProviderId;
  providerLabel: string;
  configured: boolean;
  source: ReplySource;
  /** Optional extra explanation (e.g. why a placeholder was returned). */
  note?: string;
}

/** Contract every AI provider must satisfy. Server-side only. */
export interface AIProvider {
  readonly id: ProviderId;
  readonly label: string;
  readonly configured: boolean;
  generateReply(input: GenerateReplyInput): Promise<GenerateReplyResult>;
}

/** Thrown by real providers on transport / API errors. Never faked. */
export class AIProviderError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "AIProviderError";
    this.status = status;
  }
}
