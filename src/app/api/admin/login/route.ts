/**
 * POST /api/admin/login
 * Exchanges the configured admin password for a signed httpOnly session.
 * Anything involving AI/API keys is intentionally absent.
 */

import type { NextRequest } from "next/server";
import { adminLoginSchema } from "@/lib/validation";
import {
  getClientIp,
  jsonError,
  jsonOk,
  rateLimitedResponse,
  readJson,
  serverError,
  validationError,
} from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import {
  createAdminSession,
  isAdminAuthConfigured,
  setAdminSessionCookie,
  verifyAdminPassword,
} from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  try {
    if (!isAdminAuthConfigured()) {
      return jsonError("Admin authentication is not configured on this server.", 503);
    }

    const ip = getClientIp(req);
    const limit = rateLimit(`admin-login:${ip}`, 10, 15 * 60 * 1000);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterSec);

    const parsed = adminLoginSchema.safeParse((await readJson(req)) ?? {});
    if (!parsed.success) return validationError(parsed.error);

    if (!verifyAdminPassword(parsed.data.password)) {
      return jsonError("Invalid password.", 401);
    }

    const session = createAdminSession();
    const response = jsonOk({ ok: true, csrfToken: session.csrfToken });
    return setAdminSessionCookie(response, session.token, session.maxAge);
  } catch (error) {
    return serverError("admin.login", error);
  }
}
