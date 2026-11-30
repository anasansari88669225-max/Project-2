/**
 * GET /api/chat/config
 * Public widget bootstrap: business identity + welcome message + honest
 * AI status. No secrets are exposed - only whether a provider is active.
 */

import { NextResponse } from "next/server";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { getAIProvider } from "@/lib/ai/provider";
import { serverError } from "@/lib/api";

export async function GET() {
  try {
    const business = await getOrCreateDefaultBusiness();
    const settings = business.settings;
    const provider = getAIProvider();

    return NextResponse.json({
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
