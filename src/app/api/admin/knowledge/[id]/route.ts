/**
 * PUT    /api/admin/knowledge/[id] - update a knowledge article
 * DELETE /api/admin/knowledge/[id] - delete a knowledge article
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { knowledgeArticleSchema } from "@/lib/validation";
import { jsonOk, notFound, readJson, serverError, validationError } from "@/lib/api";
import { toArticleDTO } from "@/lib/dto";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;

    const body = await readJson(req);
    const parsed = knowledgeArticleSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const existing = await db.knowledgeArticle.findUnique({ where: { id } });
    if (!existing) return notFound("Knowledge article");

    const article = await db.knowledgeArticle.update({
      where: { id },
      data: {
        title: parsed.data.title,
        content: parsed.data.content,
        category: parsed.data.category?.trim() || null,
      },
    });

    return jsonOk({ article: toArticleDTO(article) });
  } catch (error) {
    return serverError("admin.knowledge.update", error);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;

    const existing = await db.knowledgeArticle.findUnique({ where: { id } });
    if (!existing) return notFound("Knowledge article");

    await db.knowledgeArticle.delete({ where: { id } });
    return jsonOk({ deleted: true });
  } catch (error) {
    return serverError("admin.knowledge.delete", error);
  }
}
