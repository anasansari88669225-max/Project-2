/**
 * PUT    /api/admin/faqs/[id] - update a FAQ
 * DELETE /api/admin/faqs/[id] - delete a FAQ
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { faqSchema } from "@/lib/validation";
import { jsonOk, notFound, readJson, serverError, validationError } from "@/lib/api";
import { toFaqDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;

    const body = await readJson(req);
    const parsed = faqSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const existing = await db.fAQ.findUnique({ where: { id } });
    if (!existing) return notFound("FAQ");

    const faq = await db.fAQ.update({
      where: { id },
      data: {
        question: parsed.data.question,
        answer: parsed.data.answer,
        category: parsed.data.category?.trim() || null,
        ...(parsed.data.sortOrder !== undefined ? { sortOrder: parsed.data.sortOrder } : {}),
      },
    });

    return jsonOk({ faq: toFaqDTO(faq) });
  } catch (error) {
    return serverError("admin.faqs.update", error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;

    const existing = await db.fAQ.findUnique({ where: { id } });
    if (!existing) return notFound("FAQ");

    await db.fAQ.delete({ where: { id } });
    return jsonOk({ deleted: true });
  } catch (error) {
    return serverError("admin.faqs.delete", error);
  }
}
