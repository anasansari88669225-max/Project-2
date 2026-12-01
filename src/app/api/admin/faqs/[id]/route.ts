/**
 * PUT    /api/admin/faqs/[id] - update a FAQ
 * DELETE /api/admin/faqs/[id] - delete a FAQ
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { faqSchema } from "@/lib/validation";
import { jsonOk, notFound, readJson, serverError, validationError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { toFaqDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;
    const business = await getOrCreateDefaultBusiness();
    const { id } = await params;

    const body = await readJson(req);
    const parsed = faqSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const existing = await db.fAQ.findFirst({
      where: { id, businessId: business.id },
    });
    if (!existing) return notFound("FAQ");

    await db.fAQ.updateMany({
      where: { id, businessId: business.id },
      data: {
        question: parsed.data.question,
        answer: parsed.data.answer,
        category: parsed.data.category?.trim() || null,
        ...(parsed.data.sortOrder !== undefined ? { sortOrder: parsed.data.sortOrder } : {}),
      },
    });

    const faq = await db.fAQ.findFirst({ where: { id, businessId: business.id } });
    if (!faq) return notFound("FAQ");
    return jsonOk({ faq: toFaqDTO(faq) });
  } catch (error) {
    return serverError("admin.faqs.update", error);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;
    const business = await getOrCreateDefaultBusiness();
    const { id } = await params;

    const result = await db.fAQ.deleteMany({
      where: { id, businessId: business.id },
    });
    if (result.count === 0) return notFound("FAQ");

    return jsonOk({ deleted: true });
  } catch (error) {
    return serverError("admin.faqs.delete", error);
  }
}
