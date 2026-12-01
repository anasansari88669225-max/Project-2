/**
 * GET    /api/chat/conversations/[id]  - restore a conversation + messages
 * DELETE /api/chat/conversations/[id]  - clear conversation (cascade delete)
 *
 * Access requires the possession cookie issued when the thread was created.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import {
  getClientIp,
  jsonOk,
  notFound,
  rateLimitedResponse,
  serverError,
} from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { checkConversationAccess, withOwnerCookie } from "@/lib/conversation-auth";
import { toConversationDTO, toMessageDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const business = await getOrCreateDefaultBusiness();

    const conversation = await db.conversation.findFirst({
      where: { id, businessId: business.id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!conversation) return notFound("Conversation");

    const access = await checkConversationAccess(req, conversation);
    if (!access.ok) return access.response;

    return withOwnerCookie(
      jsonOk({
        conversation: toConversationDTO(conversation),
        messages: conversation.messages.map(toMessageDTO),
      }),
      access.ownerToken
    );
  } catch (error) {
    return serverError("chat.conversations.get", error);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const business = await getOrCreateDefaultBusiness();

    const ip = getClientIp(req);
    const limit = rateLimit(`delete:${ip}`, 20, 60 * 1000);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSec);

    const existing = await db.conversation.findFirst({
      where: { id, businessId: business.id },
    });
    if (!existing) return notFound("Conversation");

    const access = await checkConversationAccess(req, existing);
    if (!access.ok) return access.response;

    await db.conversation.delete({ where: { id: existing.id } });
    return jsonOk({ cleared: true });
  } catch (error) {
    return serverError("chat.conversations.delete", error);
  }
}
