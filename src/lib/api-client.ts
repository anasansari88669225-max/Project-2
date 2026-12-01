/**
 * SmartSupport AI - typed browser API client.
 * Relative paths only. Surfaces server error messages honestly.
 */

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const ADMIN_CSRF_KEY = "smartsupport:admin-csrf";

/** Store the CSRF token returned by the admin session/login endpoints. */
export function setAdminCsrfToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) window.sessionStorage.setItem(ADMIN_CSRF_KEY, token);
  else window.sessionStorage.removeItem(ADMIN_CSRF_KEY);
}

export function getAdminCsrfToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(ADMIN_CSRF_KEY);
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const isAdminWrite =
    path.startsWith("/api/admin/") &&
    !path.startsWith("/api/admin/login") &&
    !["GET", "HEAD"].includes(method);
  const csrfToken = isAdminWrite ? getAdminCsrfToken() : null;

  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(csrfToken ? { "x-csrf-token": csrfToken } : {}),
      ...(init?.headers ?? {}),
    },
  });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // empty body
  }

  if (!response.ok) {
    const message =
      (data as { error?: string } | null)?.error ?? `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return data as T;
}
