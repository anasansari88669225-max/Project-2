/**
 * GET /api/admin/session - lets the SPA restore admin state after a reload
 * and recover the CSRF token from the signed session cookie.
 */

import type { NextRequest } from "next/server";
import { jsonOk } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";

export async function GET(req: NextRequest) {
  const guard = requireAdmin(req);
  if (!guard.ok) return guard.response;

  return jsonOk({ authenticated: true, csrfToken: guard.session.csrf });
}
