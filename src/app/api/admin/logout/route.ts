/** POST /api/admin/logout - clears the signed admin session cookie. */

import type { NextRequest } from "next/server";
import { jsonOk, serverError } from "@/lib/api";
import { clearAdminSessionCookie, requireAdmin } from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  try {
    const guard = requireAdmin(req);
    if (!guard.ok) return guard.response;
    return clearAdminSessionCookie(jsonOk({ ok: true }));
  } catch (error) {
    return serverError("admin.logout", error);
  }
}
