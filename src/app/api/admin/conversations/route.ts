/**
 * GET /api/admin/conversations?status=open|pending|resolved
 * Conversation list with message counts + last message preview.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { jsonOk, serverError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { toConversationDTO } from "@/lib/dto";

const PAGE_SIZE = 50;

export async function GET(req: NextRequest) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;

    const business = await getOrCreateDefaultBusiness();

    const status = req.nextUrl.searchParams.get("status");
    const where =
      status === "open" || status === "pending" || status === "resolved"
        ? { businessId: business.id, status }
        : { businessId: business.id };

    const conversations = await db.conversation.findMany({
      where,
      orderBy: { lastActivityAt: "desc" },
      take: PAGE_SIZE,
      include: { _count: { select: { messages: true } } },
    });

    const ids = conversations.map((conversation) => conversation.id);
    const lastMessages = ids.length
      ? await db.message.findMany({
          where: { conversationId: { in: ids } },
          orderBy: { createdAt: "desc" },
        })
      : [];
    const previewByConversation = new Map<string, string>();
    for (const message of lastMessages) {
      if (!previewByConversation.has(message.conversationId)) {
        previewByConversation.set(
          message.conversationId,
          message.content.length > 140 ? `${message.content.slice(0, 140)}...` : message.content
        );
      }
    }

    return jsonOk({
      conversations: conversations.map((conversation) =>
        toConversationDTO(conversation, {
          messageCount: conversation._count.messages,
          lastMessagePreview: previewByConversation.get(conversation.id) ?? null,
        })
      ),
    });
  } catch (error) {
    return serverError("admin.conversations.list", error);
  }
}
