/**
 * SmartSupport AI - customer conversation possession check.
 *
 * Every conversation gets a random 256-bit owner token at creation time.
 * The token is stored on the row and in an httpOnly cookie; knowing a
 * conversation id alone is not enough to read, write or delete it.
 *
 * Legacy rows created before this field existed have a null token. The first
 * request that presents (or receives) a valid cookie claims the row, which
 * keeps old local sessions usable without leaving new threads open.
 */

import { randomBytes, timingSafeEqual } from "crypto";
import type { Conversation } from "@prisma/client";
import type { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";

const OWNER_COOKIE = "smartsupport_owner";
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export interface ConversationAccessOk {
  ok: true;
  ownerToken: string;
  claimed: boolean;
}

export interface ConversationAccessDenied {
  ok: false;
  response: NextResponse;
}

export type ConversationAccessResult = ConversationAccessOk | ConversationAccessDenied;

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function newToken(): string {
  return randomBytes(32).toString("hex");
}

export async function checkConversationAccess(
  req: NextRequest,
  conversation: Pick<Conversation, "id" | "ownerToken">
): Promise<ConversationAccessResult> {
  const cookieToken = req.cookies.get(OWNER_COOKIE)?.value;

  if (conversation.ownerToken) {
    if (!cookieToken || !TOKEN_PATTERN.test(cookieToken) || !safeEqual(cookieToken, conversation.ownerToken)) {
      return {
        ok: false,
        response: jsonError("You do not have access to this conversation.", 403),
      };
    }
    return { ok: true, ownerToken: conversation.ownerToken, claimed: false };
  }

  // Legacy row: bind it to the caller's cookie (or issue a new one).
  const token = cookieToken && TOKEN_PATTERN.test(cookieToken) ? cookieToken : newToken();
  await db.conversation.update({
    where: { id: conversation.id },
    data: { ownerToken: token },
  });
  return { ok: true, ownerToken: token, claimed: true };
}

export function withOwnerCookie(response: NextResponse, ownerToken: string): NextResponse {
  response.cookies.set(OWNER_COOKIE, ownerToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  return response;
}

export function generateOwnerToken(): string {
  return newToken();
}
