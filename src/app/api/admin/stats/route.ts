/**
 * GET /api/admin/stats
 * Dashboard overview. Every number is a live count from the database.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { jsonOk, serverError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { toConversationDTO } from "@/lib/dto";

const RECENT_LIMIT = 6;

export async function GET(req: NextRequest) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;

    const business = await getOrCreateDefaultBusiness();

    const [
      totalConversations,
      totalCustomerMessages,
      unresolvedConversations,
      openSupportRequests,
      faqCount,
      articleCount,
    ] = await Promise.all([
      db.conversation.count({ where: { businessId: business.id } }),
      db.message.count({
        where: { role: "customer", conversation: { businessId: business.id } },
      }),
      db.conversation.count({
        where: { businessId: business.id, status: { not: "resolved" } },
      }),
      db.supportRequest.count({
        where: { businessId: business.id, status: { not: "resolved" } },
      }),
      db.fAQ.count({ where: { businessId: business.id } }),
      db.knowledgeArticle.count({ where: { businessId: business.id } }),
    ]);

    const recent = await db.conversation.findMany({
      where: { businessId: business.id },
      orderBy: { lastActivityAt: "desc" },
      take: RECENT_LIMIT,
      include: { _count: { select: { messages: true } } },
    });

    // Last message preview per conversation (single extra query).
    const recentIds = recent.map((conversation) => conversation.id);
    const lastMessages = recentIds.length
      ? await db.message.findMany({
          where: { conversationId: { in: recentIds } },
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
      totalConversations,
      totalCustomerMessages,
      unresolvedConversations,
      openSupportRequests,
      faqCount,
      articleCount,
      recentConversations: recent.map((conversation) =>
        toConversationDTO(conversation, {
          messageCount: conversation._count.messages,
          lastMessagePreview: previewByConversation.get(conversation.id) ?? null,
        })
      ),
    });
  } catch (error) {
    return serverError("admin.stats", error);
  }
}
