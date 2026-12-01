/**
 * GET  /api/admin/faqs - list FAQs for the business
 * POST /api/admin/faqs - create a FAQ
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { faqSchema } from "@/lib/validation";
import {
  jsonOk,
  readJson,
  serverError,
  validationError,
} from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { toFaqDTO } from "@/lib/dto";

export async function GET(req: NextRequest) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;

    const business = await getOrCreateDefaultBusiness();
    const faqs = await db.fAQ.findMany({
      where: { businessId: business.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return jsonOk({ faqs: faqs.map(toFaqDTO) });
  } catch (error) {
    return serverError("admin.faqs.list", error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;

    const body = await readJson(req);
    const parsed = faqSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const business = await getOrCreateDefaultBusiness();

    const maxOrder = await db.fAQ.aggregate({
      where: { businessId: business.id },
      _max: { sortOrder: true },
    });

    const faq = await db.fAQ.create({
      data: {
        businessId: business.id,
        question: parsed.data.question,
        answer: parsed.data.answer,
        category: parsed.data.category?.trim() || null,
        sortOrder: parsed.data.sortOrder ?? (maxOrder._max.sortOrder ?? 0) + 1,
      },
    });

    return jsonOk({ faq: toFaqDTO(faq) }, 201);
  } catch (error) {
    return serverError("admin.faqs.create", error);
  }
}
