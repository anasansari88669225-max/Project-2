/**
 * SmartSupport AI - knowledge context builder.
 *
 * Loads everything a business has stored (profile, policies, FAQs,
 * knowledge articles) and shapes it into a KnowledgeContext that the
 * AI provider layer consumes. Runs server-side only.
 */

import { db } from "@/lib/db";
import type { KnowledgeContext } from "./types";

export async function buildKnowledgeContext(businessId: string): Promise<KnowledgeContext> {
  const business = await db.business.findUniqueOrThrow({
    where: { id: businessId },
    include: {
      settings: true,
      faqs: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
      articles: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  const settings = business.settings;

  return {
    businessName: business.name,
    description: business.description,
    email: business.email,
    phone: business.phone,
    address: business.address,
    timezone: business.timezone,
    businessHours: settings?.businessHours ?? null,
    welcomeMessage: settings?.welcomeMessage ?? null,
    shippingPolicy: settings?.shippingPolicy ?? null,
    returnPolicy: settings?.returnPolicy ?? null,
    pricingInfo: settings?.pricingInfo ?? null,
    customInstructions: settings?.customInstructions ?? null,
    faqs: business.faqs.map((faq) => ({
      question: faq.question,
      answer: faq.answer,
    })),
    articles: business.articles.map((article) => ({
      title: article.title,
      content: article.content,
      category: article.category,
    })),
  };
}
