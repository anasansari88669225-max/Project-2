"use client";

/**
 * SmartSupport AI - single-page application shell.
 * Two top-level modes on the / route:
 *   1. Customer view  - simulated storefront + live chat widget
 *   2. Admin dashboard - full workspace
 */

import { useState } from "react";
import { Bot, MessagesSquare, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { CustomerDemo } from "@/components/smartsupport/chat/customer-demo";
import { AdminShell } from "@/components/smartsupport/admin/admin-shell";
import { AdminAuthGate } from "@/components/smartsupport/admin/admin-auth-gate";

type Mode = "chat" | "admin";

export default function Page() {
  const [mode, setMode] = useState<Mode>("chat");

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Bot className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[15px] font-semibold leading-tight tracking-tight">SmartSupport AI</p>
              <p className="text-[11px] leading-tight text-muted-foreground">
                Customer support platform
              </p>
            </div>
          </div>

          <nav aria-label="Main views" className="flex items-center gap-1 rounded-full border bg-card p-1 shadow-sm">
            <button
              onClick={() => setMode("chat")}
              aria-current={mode === "chat" ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm transition-colors sm:px-4",
                mode === "chat"
                  ? "bg-primary text-primary-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <MessagesSquare className="h-4 w-4" />
              <span className="hidden sm:inline">Customer view</span>
              <span className="sm:hidden">Chat</span>
            </button>
            <button
              onClick={() => setMode("admin")}
              aria-current={mode === "admin" ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm transition-colors sm:px-4",
                mode === "admin"
                  ? "bg-primary text-primary-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <ShieldCheck className="h-4 w-4" />
              <span className="hidden sm:inline">Admin dashboard</span>
              <span className="sm:hidden">Admin</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1">
        {mode === "chat" ? (
          <CustomerDemo />
        ) : (
          <AdminAuthGate>
            <AdminShell />
          </AdminAuthGate>
        )}
      </main>

      {/* Sticky footer */}
      <footer className="mt-auto border-t bg-background pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p>SmartSupport AI - local development build</p>
          <p className="flex items-center gap-1.5">
            AI provider:
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono">Gemini when configured</span>
            - without an API key the chatbot falls back to stored FAQs only.
          </p>
        </div>
      </footer>
    </div>
  );
}
