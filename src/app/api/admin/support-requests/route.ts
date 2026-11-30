/**
 * GET /api/admin/support-requests?status=pending|acknowledged|resolved
 * Human-support escalation queue.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { jsonOk, serverError } from "@/lib/api";
import { toSupportRequestDTO } from "@/lib/dto";

export async function GET(req: NextRequest) {
  try {
    const business = await getOrCreateDefaultBusiness();

    const status = req.nextUrl.searchParams.get("status");
    const where =
      status === "pending" || status === "acknowledged" || status === "resolved"
        ? { businessId: business.id, status }
        : { businessId: business.id };

    const requests = await db.supportRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { conversation: true },
    });

    return jsonOk({
      supportRequests: requests.map((request) =>
        toSupportRequestDTO(request, request.conversation)
      ),
    });
  } catch (error) {
    return serverError("admin.supportRequests.list", error);
  }
}
