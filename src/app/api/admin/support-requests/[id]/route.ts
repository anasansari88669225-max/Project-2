/**
 * PATCH /api/admin/support-requests/[id]
 * Update escalation status and keep the conversation's handoff trail in sync.
 * Resolving one request only closes the conversation when no open requests remain.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { supportRequestStatusSchema } from "@/lib/validation";
import {
  jsonOk,
  notFound,
  readJson,
  serverError,
  validationError,
} from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { toSupportRequestDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;
    const business = await getOrCreateDefaultBusiness();
    const { id } = await params;

    const body = await readJson(req);
    const parsed = supportRequestStatusSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const existing = await db.supportRequest.findFirst({
      where: { id, businessId: business.id },
    });
    if (!existing) return notFound("Support request");

    await db.supportRequest.updateMany({
      where: { id, businessId: business.id },
      data: { status: parsed.data.status },
    });

    const openRequests = await db.supportRequest.findMany({
      where: {
        conversationId: existing.conversationId,
        businessId: business.id,
        status: { not: "resolved" },
      },
      select: { status: true },
    });

    const handoffStatus = openRequests.length
      ? openRequests.some((request) => request.status === "pending")
        ? "requested"
        : "acknowledged"
      : "resolved";

    await db.conversation.updateMany({
      where: { id: existing.conversationId, businessId: business.id },
      data: {
        handoffStatus,
        handoffRequested: openRequests.length > 0,
        status: openRequests.length > 0 ? "pending" : "resolved",
        lastActivityAt: new Date(),
      },
    });

    const updated = await db.supportRequest.findFirst({
      where: { id, businessId: business.id },
      include: { conversation: true },
    });
    if (!updated) return notFound("Support request");

    return jsonOk({
      supportRequest: toSupportRequestDTO(updated, updated.conversation),
    });
  } catch (error) {
    return serverError("admin.supportRequests.update", error);
  }
}
