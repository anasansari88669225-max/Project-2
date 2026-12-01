"use client";

/**
 * Minimal admin sign-in gate. The dashboard UI itself is unchanged; this only
 * gates access to it with the real server-side session.
 */

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, ShieldCheck } from "lucide-react";
import { api, ApiError, setAdminCsrfToken } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

interface SessionResponse {
  authenticated: boolean;
  csrfToken: string;
}

interface LoginResponse {
  ok: boolean;
  csrfToken: string;
}

export function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");

  const session = useQuery({
    queryKey: ["admin-session"],
    queryFn: () => api<SessionResponse>("/api/admin/session"),
    retry: false,
  });

  // Keep the CSRF token in sync after reloads and re-authentication.
  useEffect(() => {
    if (session.data?.csrfToken) setAdminCsrfToken(session.data.csrfToken);
  }, [session.data?.csrfToken]);

  const login = useMutation({
    mutationFn: (value: string) =>
      api<LoginResponse>("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ password: value }),
      }),
    onSuccess: (data) => {
      setAdminCsrfToken(data.csrfToken);
      setPassword("");
      void queryClient.invalidateQueries({ queryKey: ["admin-session"] });
      toast({ title: "Signed in to admin workspace" });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Sign-in failed",
        description: error instanceof ApiError ? error.message : "Please try again.",
      });
    },
  });

  const logout = useMutation({
    mutationFn: () => api<{ ok: boolean }>("/api/admin/logout", { method: "POST" }),
    onSuccess: () => {
      setAdminCsrfToken(null);
      void queryClient.invalidateQueries({ queryKey: ["admin-session"] });
      toast({ title: "Signed out" });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "Sign-out failed", description: error.message });
    },
  });

  if (session.isLoading) {
    return (
      <div className="mx-auto max-w-md py-16">
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!session.data?.authenticated) {
    const notConfigured =
      session.error instanceof ApiError && session.error.status === 503;

    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <Card className="shadow-sm">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">Admin sign-in</CardTitle>
            </div>
            <CardDescription>
              {notConfigured
                ? "Admin authentication is not configured. Set ADMIN_PASSWORD_HASH and ADMIN_SESSION_SECRET in .env, then restart the app."
                : "Enter the admin password to open the dashboard."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (password) login.mutate(password);
              }}
            >
              <div className="grid gap-1.5">
                <Label htmlFor="admin-password">Password</Label>
                <Input
                  id="admin-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  disabled={notConfigured || login.isPending}
                />
              </div>
              {session.error && !notConfigured && (
                <p className="text-sm text-destructive">
                  {session.error instanceof Error ? session.error.message : "Sign-in required."}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={notConfigured || !password || login.isPending}>
                {login.isPending ? "Signing in..." : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-end px-4 pt-3 sm:px-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
        >
          <LogOut className="mr-2 h-4 w-4" />
          {logout.isPending ? "Signing out..." : "Sign out"}
        </Button>
      </div>
      {children}
    </div>
  );
}
