/**
 * SmartSupport AI - real admin authentication.
 *
 * Credentials come from ADMIN_PASSWORD_HASH (scrypt) and sessions are signed
 * with ADMIN_SESSION_SECRET. No fake/local bypass exists: if either value is
 * missing, every admin endpoint fails closed with 503.
 *
 * State-changing requests also require a Same-Origin/Sec-Fetch-Site check and
 * a CSRF token that is embedded in the signed, httpOnly session cookie.
 */

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import type { NextRequest, NextResponse } from "next/server";
import { getClientIp, jsonError, rateLimitedResponse } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";

export const ADMIN_SESSION_COOKIE = "smartsupport_admin";
const SESSION_TTL_SECONDS = 8 * 60 * 60;

interface AdminSession {
  v: 1;
  exp: number;
  csrf: string;
}

export type AdminGuardResult =
  | { ok: true; session: AdminSession }
  | { ok: false; response: NextResponse };

function getSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

export function isAdminAuthConfigured(): boolean {
  return Boolean(getSecret() && process.env.ADMIN_PASSWORD_HASH?.startsWith("scrypt:"));
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

/** Verify a password against the configured scrypt hash in constant time. */
export function verifyAdminPassword(password: string): boolean {
  const stored = process.env.ADMIN_PASSWORD_HASH ?? "";
  const [scheme, saltHex, hashHex] = stored.split(":");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;

  try {
    const expected = Buffer.from(hashHex, "hex");
    if (expected.length === 0) return false;
    const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

/** Create a signed session token and its CSRF token. */
export function createAdminSession(): { token: string; csrfToken: string; maxAge: number } {
  const secret = getSecret();
  if (!secret) throw new Error("ADMIN_SESSION_SECRET is not configured");

  const csrfToken = randomBytes(24).toString("hex");
  const payload: AdminSession = {
    v: 1,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    csrf: csrfToken,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return {
    token: `${encoded}.${sign(encoded, secret)}`,
    csrfToken,
    maxAge: SESSION_TTL_SECONDS,
  };
}

/** Read and verify a session cookie. Returns null for absent/invalid/expired. */
export function readAdminSession(req: NextRequest): AdminSession | null {
  const secret = getSecret();
  if (!secret) return null;

  const raw = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (!raw) return null;

  const [encoded, signature] = raw.split(".");
  if (!encoded || !signature || !safeEqual(signature, sign(encoded, secret))) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as AdminSession;
    if (payload.v !== 1 || typeof payload.exp !== "number" || typeof payload.csrf !== "string") {
      return null;
    }
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Guard every /api/admin/* handler (except login). Returns a ready-to-return
 * error response when access is denied.
 */
export function requireAdmin(req: NextRequest): AdminGuardResult {
  if (!isAdminAuthConfigured()) {
    return {
      ok: false,
      response: jsonError("Admin authentication is not configured on this server.", 503),
    };
  }

  const session = readAdminSession(req);
  if (!session) {
    return { ok: false, response: jsonError("Admin authentication required.", 401) };
  }

  const limit = rateLimit(`admin:${getClientIp(req)}`, 300, 60 * 1000);
  if (!limit.ok) {
    return { ok: false, response: rateLimitedResponse(limit.retryAfterSec) };
  }

  const method = req.method.toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const origin = req.headers.get("origin");
    if (origin) {
      let sameOrigin = false;
      try {
        const originHost = new URL(origin).host;
        const requestHost = req.headers.get("host") ?? req.nextUrl.host;
        sameOrigin = originHost === requestHost;
      } catch {
        sameOrigin = false;
      }
      if (!sameOrigin) {
        return { ok: false, response: jsonError("Cross-origin requests are not allowed.", 403) };
      }
    }

    if (req.headers.get("sec-fetch-site") === "cross-site") {
      return { ok: false, response: jsonError("Cross-site requests are not allowed.", 403) };
    }

    const token = req.headers.get("x-csrf-token");
    if (!token || !safeEqual(token, session.csrf)) {
      return { ok: false, response: jsonError("Missing or invalid CSRF token.", 403) };
    }
  }

  return { ok: true, session };
}

export function setAdminSessionCookie(
  response: NextResponse,
  token: string,
  maxAge = SESSION_TTL_SECONDS
): NextResponse {
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  return response;
}

export function clearAdminSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
