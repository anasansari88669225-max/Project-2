/**
 * GET  /api/admin/knowledge - list knowledge articles
 * POST /api/admin/knowledge - create a knowledge article
 */

import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { knowledgeArticleSchema } from "@/lib/validation";
import { jsonOk, readJson, serverError, validationError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { toArticleDTO } from "@/lib/dto";

export async function GET(req: NextRequest) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;

    const business = await getOrCreateDefaultBusiness();
    const articles = await db.knowledgeArticle.findMany({
      where: { businessId: business.id },
      orderBy: { createdAt: "desc" },
    });
    return jsonOk({ articles: articles.map(toArticleDTO) });
  } catch (error) {
    return serverError("admin.knowledge.list", error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;

    const body = await readJson(req);
    const parsed = knowledgeArticleSchema.safeParse(body ?? {});
    if (!parsed.success) return validationError(parsed.error);

    const business = await getOrCreateDefaultBusiness();

    const article = await db.knowledgeArticle.create({
      data: {
        businessId: business.id,
        title: parsed.data.title,
        content: parsed.data.content,
        category: parsed.data.category?.trim() || null,
      },
    });

    return jsonOk({ article: toArticleDTO(article) }, 201);
  } catch (error) {
    return serverError("admin.knowledge.create", error);
  }
}
