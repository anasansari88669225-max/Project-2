/**
 * GET    /api/chat/conversations/[id]  - restore a conversation + messages
 * DELETE /api/chat/conversations/[id]  - clear conversation (cascade delete)
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  getClientIp,
  jsonOk,
  notFound,
  rateLimitedResponse,
  serverError,
} from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { toConversationDTO, toMessageDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;

    const conversation = await db.conversation.findUnique({
      where: { id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!conversation) return notFound("Conversation");

    return jsonOk({
      conversation: toConversationDTO(conversation),
      messages: conversation.messages.map(toMessageDTO),
    });
  } catch (error) {
    return serverError("chat.conversations.get", error);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;

    const ip = getClientIp(req);
    const limit = rateLimit(`delete:${ip}`, 20, 60 * 1000);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSec);

    const existing = await db.conversation.findUnique({ where: { id } });
    if (!existing) return notFound("Conversation");

    await db.conversation.delete({ where: { id } });
    return jsonOk({ cleared: true });
  } catch (error) {
    return serverError("chat.conversations.delete", error);
  }
}
