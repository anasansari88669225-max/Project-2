/**
 * GET /api/health
 * Database connectivity check. Uses a single constant query (never
 * arbitrary SQL from callers).
 */

import { db } from "@/lib/db";
import { jsonOk, serverError } from "@/lib/api";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return jsonOk({
      ok: true,
      database: "connected",
      time: new Date().toISOString(),
    });
  } catch (error) {
    return serverError("health", error);
  }
}
