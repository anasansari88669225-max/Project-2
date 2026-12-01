"use client";

/**
 * SmartSupport AI - admin dashboard shell.
 * Dark sidebar navigation with the seven dashboard sections; collapses
 * to a scrollable top nav on mobile.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  BookOpen,
  Bot,
  Headset,
  HelpCircle,
  LayoutDashboard,
  MessagesSquare,
  Settings2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api-client";
import { OverviewView } from "./overview-view";
import { ConversationsView } from "./conversations-view";
import { KnowledgeView } from "./knowledge-view";
import { FaqView } from "./faq-view";
import { SettingsView } from "./settings-view";
import { AnalyticsView } from "./analytics-view";
import { SupportRequestsView } from "./support-requests-view";

export type AdminSection =
  | "overview"
  | "conversations"
  | "knowledge"
  | "faqs"
  | "settings"
  | "analytics"
  | "support";

const SECTIONS: { id: AdminSection; label: string; icon: typeof LayoutDashboard; hint: string }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, hint: "Live metrics and recent activity" },
  { id: "conversations", label: "Conversations", icon: MessagesSquare, hint: "Read and manage every thread" },
  { id: "knowledge", label: "Knowledge Base", icon: BookOpen, hint: "Articles the AI can use as context" },
  { id: "faqs", label: "FAQs", icon: HelpCircle, hint: "Quick answers matched instantly" },
  { id: "settings", label: "Business Settings", icon: Settings2, hint: "Profile, policies and instructions" },
  { id: "analytics", label: "Analytics", icon: BarChart3, hint: "Volume, statuses and reply sources" },
  { id: "support", label: "Support requests", icon: Headset, hint: "Acknowledge and resolve escalations" },
];

export function AdminShell() {
  const [section, setSection] = useState<AdminSection>("overview");
  const active = SECTIONS.find((entry) => entry.id === section)!;

  const { data: config } = useQuery({
    queryKey: ["chat-config"],
    queryFn: () => api<{ business: { name: string } }>("/api/chat/config"),
  });
  const businessName = config?.business.name ?? "My business";

  return (
    <div className="flex min-h-[calc(100vh-8.5rem)]">
      {/* Desktop sidebar */}
      <aside className="sticky top-[4.5rem] hidden h-[calc(100vh-4.5rem)] w-64 shrink-0 flex-col border-r bg-zinc-950 text-zinc-100 lg:flex">
        <div className="px-5 py-5">
          <p className="text-[11px] font-medium uppercase tracking-widest text-zinc-500">
            Workspace
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-white">{businessName}</p>
        </div>
        <nav className="flex-1 space-y-1 px-3" aria-label="Dashboard sections">
          {SECTIONS.map((entry) => {
            const Icon = entry.icon;
            const isActive = section === entry.id;
            return (
              <button
                key={entry.id}
                onClick={() => setSection(entry.id)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {entry.label}
              </button>
            );
          })}
        </nav>
        <div className="border-t border-zinc-900 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900">
              <Bot className="h-4 w-4 text-emerald-400" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-zinc-200">SmartSupport AI</p>
              <p className="text-[10px] text-zinc-500">Admin workspace</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Content */}
      <div className="min-w-0 flex-1">
        {/* Mobile nav */}
        <div className="border-b bg-background lg:hidden">
          <div className="flex gap-1 overflow-x-auto px-3 py-2">
            {SECTIONS.map((entry) => {
              const Icon = entry.icon;
              const isActive = section === entry.id;
              return (
                <button
                  key={entry.id}
                  onClick={() => setSection(entry.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
                    isActive
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-muted-foreground hover:bg-muted"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {entry.label}
                </button>
              );
            })}
          </div>
        </div>

        <header className="border-b bg-background px-4 py-4 sm:px-6">
          <h2 className="text-lg font-semibold tracking-tight">{active.label}</h2>
          <p className="text-sm text-muted-foreground">{active.hint}</p>
        </header>

        <main className="px-4 py-6 sm:px-6">
          {section === "overview" && <OverviewView onOpenConversation={() => setSection("conversations")} />}
          {section === "conversations" && <ConversationsView />}
          {section === "knowledge" && <KnowledgeView />}
          {section === "faqs" && <FaqView />}
          {section === "settings" && <SettingsView />}
          {section === "analytics" && <AnalyticsView />}
          {section === "support" && <SupportRequestsView />}
        </main>
      </div>
    </div>
  );
}
