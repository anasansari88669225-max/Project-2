/**
 * POST /api/chat/conversations/[id]/messages
 *
 * The core chat pipeline, entirely server-side:
 *   1. Validate + rate limit the customer message.
 *   2. Persist the customer message.
 *   3. Build the business KnowledgeContext from the database.
 *   4. Replay recent history to the active AI provider
 *      (Gemini when GEMINI_API_KEY is set, honest placeholder otherwise).
 *   5. Persist the bot reply together with its true source
 *      ("ai" | "faq" | "placeholder") and return it.
 *
 * If the AI provider fails, NO fake reply is stored - the API returns
 * an error and the widget surfaces it to the customer.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { sendMessageSchema } from "@/lib/validation";
import { rateLimit } from "@/lib/rate-limit";
import {
  getClientIp,
  jsonError,
  jsonOk,
  notFound,
  rateLimitedResponse,
  readJson,
  serverError,
  validationError,
} from "@/lib/api";
import { toMessageDTO } from "@/lib/dto";
import { buildKnowledgeContext } from "@/lib/ai/context";
import { getAIProvider } from "@/lib/ai/provider";
import { AIProviderError, type AIChatMessage } from "@/lib/ai/types";

type Params = { params: Promise<{ id: string }> };

const MESSAGE_LIMIT = 20; // messages per minute per IP
const HISTORY_TURNOFFSET = 12; // last messages replayed to the provider

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;

    const ip = getClientIp(req);
    const limit = rateLimit(`message:${ip}`, MESSAGE_LIMIT, 60 * 1000);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSec);

    const body = await readJson(req);
    const parsed = sendMessageSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const conversation = await db.conversation.findUnique({
      where: { id },
    });
    if (!conversation) return notFound("Conversation");

    // 1. Persist the customer's message first - it must never be lost.
    const customerMessage = await db.message.create({
      data: {
        conversationId: conversation.id,
        role: "customer",
        content: parsed.data.content,
      },
    });
    await db.conversation.update({
      where: { id: conversation.id },
      data: { lastActivityAt: new Date() },
    });

    // 2. Gather business knowledge (server-side only).
    const context = await buildKnowledgeContext(conversation.businessId);

    // 3. Replay recent history to the provider.
    const history = await db.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "desc" },
      take: HISTORY_TURNOFFSET,
    });
    const chatHistory: AIChatMessage[] = history
      .reverse()
      .filter((message) => message.role === "customer" || message.role === "bot")
      .map((message) => ({
        role: message.role === "customer" ? "user" : "assistant",
        content: message.content,
      }));

    // 4. Generate the reply through the active provider.
    const provider = getAIProvider();
    let result;
    try {
      result = await provider.generateReply({ messages: chatHistory, context });
    } catch (error) {
      // Provider failure: report honestly, store nothing fake.
      if (error instanceof AIProviderError) {
        console.error("[smartsupport] AI provider error:", error.message);
        return jsonError(
          "The assistant provider failed to answer. Your message was saved and our team can see it in the dashboard.",
          502
        );
      }
      throw error;
    }

    // 5. Persist the bot reply with its honest source label.
    const botMessage = await db.message.create({
      data: {
        conversationId: conversation.id,
        role: "bot",
        content: result.reply,
        source: result.source,
      },
    });
    await db.conversation.update({
      where: { id: conversation.id },
      data: { lastActivityAt: new Date() },
    });

    return jsonOk({
      customerMessage: toMessageDTO(customerMessage),
      reply: {
        message: toMessageDTO(botMessage),
        source: result.source,
        provider: result.provider,
        providerLabel: result.providerLabel,
        configured: result.configured,
        note: result.note ?? null,
      },
    });
  } catch (error) {
    return serverError("chat.messages.create", error);
  }
}
