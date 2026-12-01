"use client";

/**
 * SmartSupport AI - admin Overview.
 * Stat cards, AI provider status card and recent conversations.
 * All numbers are live counts from the database.
 */

import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  HelpCircle,
  MessagesSquare,
  Sparkles,
  UserRound,
} from "lucide-react";
import { api } from "@/lib/api-client";
import type { ConversationDTO } from "@/lib/dto";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { CONVERSATION_STATUS, StatusPill, formatRelative } from "../shared/format";

interface StatsDTO {
  totalConversations: number;
  totalCustomerMessages: number;
  unresolvedConversations: number;
  openSupportRequests: number;
  faqCount: number;
  articleCount: number;
  recentConversations: (ConversationDTO & {
    messageCount?: number;
    lastMessagePreview?: string | null;
  })[];
}

interface ChatConfig {
  ai: { configured: boolean; provider: string; label: string };
}

function StatCard({
  label,
  value,
  icon: Icon,
  hint,
}: {
  label: string;
  value: number | string;
  icon: typeof MessagesSquare;
  hint: string;
}) {
  return (
    <Card className="shadow-sm">
      <CardContent className="flex items-start justify-between p-5">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1.5 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </span>
      </CardContent>
    </Card>
  );
}

export function OverviewView({ onOpenConversation }: { onOpenConversation: () => void }) {
  const { data: stats, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => api<StatsDTO>("/api/admin/stats"),
    refetchInterval: 30_000,
  });

  const { data: config } = useQuery({
    queryKey: ["chat-config"],
    queryFn: () => api<ChatConfig>("/api/chat/config"),
  });

  const aiConfigured = config?.ai.configured ?? false;

  if (isError) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm text-muted-foreground">Could not load dashboard statistics.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* AI provider status */}
      <Card
        className={`border-l-4 shadow-sm ${aiConfigured ? "border-l-emerald-500" : "border-l-amber-500"}`}
      >
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <p className="font-medium leading-tight">
                {aiConfigured ? "AI provider connected" : "AI provider not connected yet"}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {aiConfigured
                  ? `${config?.ai.label} is answering customers using your business knowledge.`
                  : "No Gemini API key is configured, so the chatbot currently answers only from stored FAQs via the clearly-labeled mock provider. Add GEMINI_API_KEY to .env and restart the server to enable Gemini."}
              </p>
            </div>
          </div>
          {!aiConfigured && (
            <code className="shrink-0 rounded-md bg-muted px-3 py-1.5 font-mono text-xs">
              GEMINI_API_KEY in .env
            </code>
          )}
        </CardContent>
      </Card>

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading || !stats ? (
          Array.from({ length: 4 }).map((_, index) => (
            <Card key={index}>
              <CardContent className="p-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-3 h-8 w-16" />
                <Skeleton className="mt-2 h-3 w-32" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <StatCard
              label="Total conversations"
              value={stats.totalConversations}
              icon={MessagesSquare}
              hint="Every chat session created"
            />
            <StatCard
              label="Customer messages"
              value={stats.totalCustomerMessages}
              icon={UserRound}
              hint="Messages sent by customers"
            />
            <StatCard
              label="Unresolved conversations"
              value={stats.unresolvedConversations}
              icon={Sparkles}
              hint="Open or awaiting human"
            />
            <StatCard
              label="Human support requests"
              value={stats.openSupportRequests}
              icon={HelpCircle}
              hint="Escalations not yet resolved"
            />
          </>
        )}
      </div>

      {/* Knowledge snapshot */}
      {stats && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <HelpCircle className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-medium">FAQ entries</p>
                  <p className="text-xs text-muted-foreground">Answered instantly, even without AI</p>
                </div>
              </div>
              <p className="text-2xl font-semibold tabular-nums">{stats.faqCount}</p>
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <BookOpen className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-medium">Knowledge articles</p>
                  <p className="text-xs text-muted-foreground">Fed to the AI as context</p>
                </div>
              </div>
              <p className="text-2xl font-semibold tabular-nums">{stats.articleCount}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Recent conversations */}
      <Card className="shadow-sm">
        <CardHeader className="flex items-center justify-between pb-3">
          <CardTitle className="text-base">Recent conversations</CardTitle>
          <Button variant="outline" size="sm" onClick={onOpenConversation}>
            View all
          </Button>
        </CardHeader>
        <CardContent className="pt-0">
          {isLoading || !stats ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-16 w-full" />
              ))}
            </div>
          ) : stats.recentConversations.length === 0 ? (
            <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
              No conversations yet. Open the customer chat demo and send a message - it will appear
              here instantly.
            </p>
          ) : (
            <ul className="divide-y">
              {stats.recentConversations.map((conversation) => (
                <li key={conversation.id} className="flex items-center gap-4 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                    {(conversation.customerName ?? "Guest").slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">
                        {conversation.customerName ?? "Guest customer"}
                      </p>
                      <StatusPill status={conversation.status} map={CONVERSATION_STATUS} />
                      {conversation.handoffRequested && (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                          Human requested
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {conversation.lastMessagePreview ?? "No messages yet"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs text-muted-foreground">{conversation.messageCount} msgs</p>
                    <p className="text-[11px] text-muted-foreground/70">
                      {formatRelative(conversation.lastActivityAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
