/**
 * GET   /api/admin/conversations/[id] - full thread incl. support requests
 * PATCH /api/admin/conversations/[id] - update conversation status
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { conversationStatusSchema } from "@/lib/validation";
import {
  jsonOk,
  notFound,
  readJson,
  serverError,
  validationError,
} from "@/lib/api";
import { toConversationDTO, toMessageDTO, toSupportRequestDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;

    const conversation = await db.conversation.findUnique({
      where: { id },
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
    const { id } = await params;

    const body = await readJson(req);
    const parsed = conversationStatusSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const existing = await db.conversation.findUnique({ where: { id } });
    if (!existing) return notFound("Conversation");

    const updated = await db.conversation.update({
      where: { id },
      data: {
        status: parsed.data.status,
        // Resolving a conversation also closes out its handoff trail.
        ...(parsed.data.status === "resolved" ? { handoffStatus: "resolved" } : {}),
      },
    });

    return jsonOk({ conversation: toConversationDTO(updated) });
  } catch (error) {
    return serverError("admin.conversations.update", error);
  }
}
