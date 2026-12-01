/**
 * POST /api/chat/conversations/[id]/messages
 *
 * The core chat pipeline, entirely server-side:
 *   1. Validate + rate limit + authorize the customer message.
 *   2. Build the business KnowledgeContext from the database.
 *   3. Replay recent history plus the current message to the active provider
 *      (Gemini when configured, otherwise the clearly-labeled FAQ mock).
 *   4. Persist the customer message and bot reply atomically only after the
 *      provider succeeds, so a failed send can be retried without duplicates.
 *   5. Return both messages with their true source labels.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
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
import { checkConversationAccess, withOwnerCookie } from "@/lib/conversation-auth";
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
    const business = await getOrCreateDefaultBusiness();

    const ip = getClientIp(req);
    const limit = rateLimit(`message:${ip}`, MESSAGE_LIMIT, 60 * 1000);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSec);

    const body = await readJson(req);
    const parsed = sendMessageSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const conversation = await db.conversation.findFirst({
      where: { id, businessId: business.id },
    });
    if (!conversation) return notFound("Conversation");

    const access = await checkConversationAccess(req, conversation);
    if (!access.ok) return access.response;

    // 1. Gather business knowledge (server-side only).
    const context = await buildKnowledgeContext(conversation.businessId);

    // 2. Replay recent history to the provider, including the new message.
    const history = await db.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "desc" },
      take: HISTORY_TURNOFFSET,
    });
    const chatHistory: AIChatMessage[] = [
      ...history
        .reverse()
        .filter((message) => message.role === "customer" || message.role === "bot")
        .map((message) => ({
          role: message.role === "customer" ? ("user" as const) : ("assistant" as const),
          content: message.content,
        })),
      { role: "user" as const, content: parsed.data.content },
    ];

    // 3. Generate the reply through the active provider.
    const provider = getAIProvider();
    let result;
    try {
      result = await provider.generateReply({ messages: chatHistory, context });
    } catch (error) {
      if (error instanceof AIProviderError) {
        console.error("[smartsupport] AI provider error:", error.message);
        return jsonError("The assistant provider failed to answer. Nothing was saved; please retry.", 502);
      }
      throw error;
    }

    // 4. Persist both messages atomically.
    const now = new Date();
    const [customerMessage, botMessage] = await db.$transaction([
      db.message.create({
        data: {
          conversationId: conversation.id,
          role: "customer",
          content: parsed.data.content,
          createdAt: now,
        },
      }),
      db.message.create({
        data: {
          conversationId: conversation.id,
          role: "bot",
          content: result.reply,
          source: result.source,
          createdAt: now,
        },
      }),
      db.conversation.update({
        where: { id: conversation.id },
        data: { lastActivityAt: now },
      }),
    ]);

    return withOwnerCookie(
      jsonOk({
        customerMessage: toMessageDTO(customerMessage),
        reply: {
          message: toMessageDTO(botMessage),
          source: result.source,
          provider: result.provider,
          providerLabel: result.providerLabel,
          configured: result.configured,
          note: result.note ?? null,
        },
      }),
      access.ownerToken
    );
  } catch (error) {
    return serverError("chat.messages.create", error);
  }
}
