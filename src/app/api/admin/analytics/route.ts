/**
 * GET /api/admin/analytics
 * Basic analytics computed from real message/conversation rows:
 * daily volume for the last 14 days, status distribution, and a
 * breakdown of how bot replies were produced (AI / FAQ / placeholder).
 */

import { db } from "@/lib/db";
import { getOrCreateDefaultBusiness } from "@/lib/business";
import { jsonOk, serverError } from "@/lib/api";

const DAYS = 14;

export async function GET() {
  try {
    const business = await getOrCreateDefaultBusiness();

    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (DAYS - 1));

    const [conversations, messages, statusRows] = await Promise.all([
      db.conversation.findMany({
        where: { businessId: business.id, createdAt: { gte: since } },
        select: { createdAt: true, status: true },
      }),
      db.message.findMany({
        where: { createdAt: { gte: since }, conversation: { businessId: business.id } },
        select: { role: true, source: true, createdAt: true },
      }),
      db.conversation.findMany({
        where: { businessId: business.id },
        select: { status: true },
      }),
    ]);

    // Day buckets keyed by YYYY-MM-DD (UTC-safe local date labels).
    const dayKeys: string[] = [];
    for (let i = 0; i < DAYS; i++) {
      const date = new Date(since);
      date.setDate(since.getDate() + i);
      dayKeys.push(date.toISOString().slice(0, 10));
    }

    const daily = dayKeys.map((day) => ({
      date: day,
      customerMessages: 0,
      botMessages: 0,
      conversations: 0,
    }));
    const index = new Map(daily.map((entry, i) => [entry.date, i]));

    for (const conversation of conversations) {
      const bucket = daily[index.get(conversation.createdAt.toISOString().slice(0, 10)) ?? -1];
      if (bucket) bucket.conversations += 1;
    }
    for (const message of messages) {
      const bucket = daily[index.get(message.createdAt.toISOString().slice(0, 10)) ?? -1];
      if (!bucket) continue;
      if (message.role === "customer") bucket.customerMessages += 1;
      else if (message.role === "bot") bucket.botMessages += 1;
    }

    const statusCounts = { open: 0, pending: 0, resolved: 0 };
    for (const row of statusRows) {
      if (row.status in statusCounts) statusCounts[row.status as keyof typeof statusCounts] += 1;
    }

    const replySources = { ai: 0, faq: 0, placeholder: 0, other: 0 };
    for (const message of messages) {
      if (message.role !== "bot") continue;
      if (message.source === "ai" || message.source === "faq" || message.source === "placeholder") {
        replySources[message.source] += 1;
      } else {
        replySources.other += 1;
      }
    }

    const totalMessages = messages.length;
    const totalConversations = statusRows.length;

    return jsonOk({
      rangeDays: DAYS,
      daily,
      statusCounts,
      replySources,
      totals: {
        messages: totalMessages,
        conversations: totalConversations,
        avgMessagesPerConversation:
          totalConversations > 0
            ? Math.round((totalMessages / totalConversations) * 10) / 10
            : 0,
      },
    });
  } catch (error) {
    return serverError("admin.analytics", error);
  }
}
