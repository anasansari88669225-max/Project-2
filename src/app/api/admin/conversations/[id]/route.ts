/**
 * GET   /api/admin/conversations/[id] - full thread incl. support requests
 * PATCH /api/admin/conversations/[id] - update conversation status
 *
 * All access is scoped to the active business.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { conversationStatusSchema } from "@/lib/validation";
import {
  jsonOk,
  notFound,
  readJson,
  serverError,
  validationError,
} from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { toConversationDTO, toMessageDTO, toSupportRequestDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;
    const business = await getOrCreateDefaultBusiness();
    const { id } = await params;

    const conversation = await db.conversation.findFirst({
      where: { id, businessId: business.id },
      include: {
        messages: { orderBy: { createdAt: "asc" } },
        supportRequests: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!conversation) return notFound("Conversation");

    return jsonOk({
      conversation: toConversationDTO(conversation),
      messages: conversation.messages.map(toMessageDTO),
      supportRequests: conversation.supportRequests.map((request) =>
        toSupportRequestDTO(request, conversation)
      ),
    });
  } catch (error) {
    return serverError("admin.conversations.get", error);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;
    const business = await getOrCreateDefaultBusiness();
    const { id } = await params;

    const body = await readJson(req);
    const parsed = conversationStatusSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const existing = await db.conversation.findFirst({
      where: { id, businessId: business.id },
    });
    if (!existing) return notFound("Conversation");

    const resolving = parsed.data.status === "resolved";
    await db.$transaction([
      // Resolving a conversation also closes its outstanding escalations.
      db.supportRequest.updateMany({
        where: { conversationId: id, businessId: business.id, status: { not: "resolved" } },
        data: { status: "resolved" },
      }),
      db.conversation.updateMany({
        where: { id, businessId: business.id },
        data: {
          status: parsed.data.status,
          handoffStatus: resolving ? "resolved" : existing.handoffStatus,
          handoffRequested: resolving ? false : existing.handoffRequested,
          lastActivityAt: new Date(),
        },
      }),
    ]);

    const updated = await db.conversation.findFirst({
      where: { id, businessId: business.id },
    });
    if (!updated) return notFound("Conversation");
    return jsonOk({ conversation: toConversationDTO(updated) });
  } catch (error) {
    return serverError("admin.conversations.update", error);
  }
}
