/**
 * POST /api/chat/conversations/[id]/handoff
 * Customer asks for a human. Creates a SupportRequest, flags the
 * conversation, moves it into "pending" and leaves a visible system message.
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { handoffSchema } from "@/lib/validation";
import { rateLimit } from "@/lib/rate-limit";
import {
  getClientIp,
  jsonOk,
  notFound,
  rateLimitedResponse,
  readJson,
  serverError,
  validationError,
} from "@/lib/api";
import { checkConversationAccess, withOwnerCookie } from "@/lib/conversation-auth";
import { toMessageDTO, toSupportRequestDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

const RATE_LIMIT = 5; // handoff requests per 10 minutes per IP

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const business = await getOrCreateDefaultBusiness();

    const ip = getClientIp(req);
    const limit = rateLimit(`handoff:${ip}`, RATE_LIMIT, 10 * 60 * 1000);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSec);

    const body = await readJson(req);
    const parsed = handoffSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const conversation = await db.conversation.findFirst({
      where: { id, businessId: business.id },
    });
    if (!conversation) return notFound("Conversation");

    const access = await checkConversationAccess(req, conversation);
    if (!access.ok) return access.response;

    const customerName = parsed.data.customerName?.trim() || undefined;
    const customerEmail = parsed.data.customerEmail?.trim() || undefined;
    const reason = parsed.data.reason?.trim() || undefined;

    const supportRequest = await db.supportRequest.create({
      data: {
        conversationId: conversation.id,
        businessId: conversation.businessId,
        reason,
        status: "pending",
      },
    });

    await db.conversation.update({
      where: { id: conversation.id },
      data: {
        customerName: customerName ?? conversation.customerName,
        customerEmail: customerEmail ?? conversation.customerEmail,
        handoffRequested: true,
        handoffStatus: "requested",
        status: "pending",
        lastActivityAt: new Date(),
      },
    });

    const systemMessage = await db.message.create({
      data: {
        conversationId: conversation.id,
        role: "system",
        content: `Human support requested. ${
          reason ? `Reason: ${reason}. ` : ""
        }A team member will follow up${customerEmail ? ` at ${customerEmail}` : ""}.`,
      },
    });

    return withOwnerCookie(
      jsonOk(
        {
          supportRequest: toSupportRequestDTO(supportRequest),
          message: toMessageDTO(systemMessage),
        },
        201
      ),
      access.ownerToken
    );
  } catch (error) {
    return serverError("chat.handoff", error);
  }
}
