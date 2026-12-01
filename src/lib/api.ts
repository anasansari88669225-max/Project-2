/**
 * SmartSupport AI - shared API route helpers.
 * JSON responses, client IP extraction, rate limit responses, and
 * safe body parsing. All handlers go through these for consistent
 * error shapes.
 */

import { NextRequest, NextResponse } from "next/server";

/**
 * Client IP for rate limiting. Forwarded headers are only trusted when the
 * deployment explicitly marks a reverse proxy as trusted, otherwise a caller
 * could rotate `X-Forwarded-For` to bypass every limiter.
 */
export function getClientIp(req: NextRequest): string {
  if (process.env.TRUST_PROXY === "1") {
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0].trim();
    const real = req.headers.get("x-real-ip");
    if (real) return real;
  }
  return "local-client";
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data as unknown as Record<string, unknown>, { status });
}

export function jsonError(
  message: string,
  status = 400,
  details?: unknown
): NextResponse {
  return NextResponse.json({ error: message, details }, { status });
}

export function rateLimitedResponse(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: "Too many requests. Please slow down and try again shortly." },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
  );
}

/** Safely read a JSON body (returns null for invalid/empty payloads). */
export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/** 422 response built from a failed Zod parse. */
export function validationError(error: {
  issues: { path: (string | number | symbol)[]; message: string }[];
}): NextResponse {
  const issue = error.issues[0];
  const field = issue?.path?.join(".");
  return jsonError(
    `${issue ? `${field ? `${field}: ` : ""}${issue.message}` : "Invalid request data"}`,
    422,
    error.issues
  );
}

/** Log a server error without leaking internals; return a generic 500. */
export function serverError(context: string, error: unknown): NextResponse {
  const detail = error instanceof Error ? error.message : String(error);
  console.error(`[smartsupport] ${context}:`, detail);
  return jsonError("An unexpected server error occurred. Please try again.", 500);
}

export function notFound(what: string): NextResponse {
  return jsonError(`${what} not found.`, 404);
}
