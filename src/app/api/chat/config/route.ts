/**
 * GET /api/chat/config
 * Public widget bootstrap: business identity + welcome message + honest
 * AI status. No secrets are exposed - only whether a provider is active.
 */

import type { NextRequest } from "next/server";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { getAIProvider } from "@/lib/ai/provider";
import { getClientIp, jsonOk, rateLimitedResponse, serverError } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  try {
    const limit = rateLimit(`chat-config:${getClientIp(req)}`, 120, 60 * 1000);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSec);

    const business = await getOrCreateDefaultBusiness();
    const settings = business.settings;
    const provider = getAIProvider();

    return jsonOk({
      business: {
        id: business.id,
        name: business.name,
        description: business.description,
        email: business.email,
        phone: business.phone,
        address: business.address,
        timezone: business.timezone,
      },
      welcomeMessage: settings?.welcomeMessage ?? null,
      businessHours: settings?.businessHours ?? null,
      ai: {
        configured: provider.configured,
        provider: provider.id,
        label: provider.label,
      },
    });
  } catch (error) {
    return serverError("chat.config", error);
  }
}
