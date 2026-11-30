/**
 * PATCH /api/admin/support-requests/[id]
 * Update escalation status; resolving a request also updates the
 * conversation's handoff trail.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { supportRequestStatusSchema } from "@/lib/validation";
import {
  jsonOk,
  notFound,
  readJson,
  serverError,
  validationError,
} from "@/lib/api";
import { toSupportRequestDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;

    const body = await readJson(req);
    const parsed = supportRequestStatusSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const existing = await db.supportRequest.findUnique({ where: { id } });
    if (!existing) return notFound("Support request");

    const updated = await db.supportRequest.update({
      where: { id },
      data: { status: parsed.data.status },
    });

    // Keep the conversation's handoff trail in sync.
    const handoffStatus =
      parsed.data.status === "acknowledged" ? "acknowledged" : parsed.data.status === "resolved" ? "resolved" : "requested";
    await db.conversation.update({
      where: { id: existing.conversationId },
      data: {
        handoffStatus,
        ...(parsed.data.status === "resolved" ? { status: "resolved" } : {}),
      },
    });

    return jsonOk({
      supportRequest: toSupportRequestDTO(
        updated,
        await db.conversation.findUnique({ where: { id: existing.conversationId } })
      ),
    });
  } catch (error) {
    return serverError("admin.supportRequests.update", error);
  }
}
