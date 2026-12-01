/**
 * POST /api/chat/conversations
 * Creates a conversation and stores the welcome message as the first
 * bot message so the history is reproducible from the database.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { createConversationSchema } from "@/lib/validation";
import { rateLimit } from "@/lib/rate-limit";
import {
  getClientIp,
  jsonOk,
  rateLimitedResponse,
  readJson,
  serverError,
  validationError,
} from "@/lib/api";
import { toConversationDTO, toMessageDTO } from "@/lib/dto";
import { generateOwnerToken, withOwnerCookie } from "@/lib/conversation-auth";

const RATE_LIMIT = 10; // new conversations per 10 minutes per IP

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = rateLimit(`conversation:${ip}`, RATE_LIMIT, 10 * 60 * 1000);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSec);

    const body = await readJson(req);
    const parsed = createConversationSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const business = await getOrCreateDefaultBusiness();

    const customerName = parsed.data.customerName?.trim() || undefined;
    const customerEmail = parsed.data.customerEmail?.trim() || undefined;

    const ownerToken = generateOwnerToken();
    const conversation = await db.conversation.create({
      data: {
        businessId: business.id,
        customerName,
        customerEmail,
        ownerToken,
      },
    });

    const welcome =
      business.settings?.welcomeMessage?.trim() ||
      `Hi! I'm the ${business.name} assistant. How can I help you today?`;

    const message = await db.message.create({
      data: {
        conversationId: conversation.id,
        role: "bot",
        content: welcome,
      },
    });

    return withOwnerCookie(
      jsonOk(
        {
          conversation: toConversationDTO(conversation),
          messages: [toMessageDTO(message)],
        },
        201
      ),
      ownerToken
    );
  } catch (error) {
    return serverError("chat.conversations.create", error);
  }
}
