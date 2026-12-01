/**
 * PUT    /api/admin/knowledge/[id] - update a knowledge article
 * DELETE /api/admin/knowledge/[id] - delete a knowledge article
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { knowledgeArticleSchema } from "@/lib/validation";
import { jsonOk, notFound, readJson, serverError, validationError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { toArticleDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;
    const business = await getOrCreateDefaultBusiness();
    const { id } = await params;

    const body = await readJson(req);
    const parsed = knowledgeArticleSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const existing = await db.knowledgeArticle.findFirst({
      where: { id, businessId: business.id },
    });
    if (!existing) return notFound("Knowledge article");

    await db.knowledgeArticle.updateMany({
      where: { id, businessId: business.id },
      data: {
        title: parsed.data.title,
        content: parsed.data.content,
        category: parsed.data.category?.trim() || null,
      },
    });

    const article = await db.knowledgeArticle.findFirst({
      where: { id, businessId: business.id },
    });
    if (!article) return notFound("Knowledge article");
    return jsonOk({ article: toArticleDTO(article) });
  } catch (error) {
    return serverError("admin.knowledge.update", error);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;
    const business = await getOrCreateDefaultBusiness();
    const { id } = await params;

    const result = await db.knowledgeArticle.deleteMany({
      where: { id, businessId: business.id },
    });
    if (result.count === 0) return notFound("Knowledge article");

    return jsonOk({ deleted: true });
  } catch (error) {
    return serverError("admin.knowledge.delete", error);
  }
}
