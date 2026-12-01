/**
 * GET /api/admin/business - business profile + settings (for the editor)
 * PUT /api/admin/business - update profile + settings
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { businessUpdateSchema } from "@/lib/validation";
import { jsonOk, readJson, serverError, validationError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { toBusinessDTO } from "@/lib/dto";

export async function GET(req: NextRequest) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;

    const business = await getOrCreateDefaultBusiness();
    return jsonOk({ business: toBusinessDTO(business) });
  } catch (error) {
    return serverError("admin.business.get", error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;

    const body = await readJson(req);
    const parsed = businessUpdateSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const business = await getOrCreateDefaultBusiness();
    const data = parsed.data;

    // Validate the businessHours JSON blob if provided.
    if (data.settings?.businessHours) {
      try {
        const hours = JSON.parse(data.settings.businessHours);
        if (
          !Array.isArray(hours) ||
          hours.some(
            (entry) =>
              !entry ||
              typeof entry.day !== "string" ||
              typeof entry.hours !== "string"
          )
        ) {
          return validationError({
            issues: [
              {
                path: ["settings.businessHours"],
                message: "Business hours must be a JSON array of { day, hours } entries",
              },
            ],
          });
        }
      } catch {
        return validationError({
          issues: [
            {
              path: ["settings.businessHours"],
              message: "Business hours is not valid JSON",
            },
          ],
        });
      }
    }

    await db.business.update({
      where: { id: business.id },
      data: {
        name: data.name,
        description: data.description?.trim() || null,
        email: data.email?.trim() || null,
        phone: data.phone?.trim() || null,
        address: data.address?.trim() || null,
        timezone: data.timezone?.trim() || "UTC",
      },
    });

    const settings = data.settings
      ? {
          welcomeMessage: data.settings.welcomeMessage?.trim() || null,
          businessHours: data.settings.businessHours?.trim() || null,
          shippingPolicy: data.settings.shippingPolicy?.trim() || null,
          returnPolicy: data.settings.returnPolicy?.trim() || null,
          pricingInfo: data.settings.pricingInfo?.trim() || null,
          customInstructions: data.settings.customInstructions?.trim() || null,
        }
      : undefined;

    await db.businessSettings.upsert({
      where: { businessId: business.id },
      create: { businessId: business.id, ...((settings ?? {}) as object) },
      update: settings ?? {},
    });

    const updated = await db.business.findUniqueOrThrow({
      where: { id: business.id },
      include: { settings: true },
    });
    return jsonOk({ business: toBusinessDTO(updated) });
  } catch (error) {
    return serverError("admin.business.update", error);
  }
}
