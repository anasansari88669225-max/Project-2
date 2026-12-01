"use client";

/**
 * SmartSupport AI - admin Conversations view.
 * Filterable list + full thread viewer in a side panel, with status
 * updates, customer info and handoff trail.
 */

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, MessagesSquare, UserRound, UserRoundCog } from "lucide-react";
import { api } from "@/lib/api-client";
import type { ConversationDTO, MessageDTO, SupportRequestDTO } from "@/lib/dto";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { CONVERSATION_STATUS, SUPPORT_STATUS, StatusPill, formatDateTime } from "../shared/format";

interface ConversationListResponse {
  conversations: (ConversationDTO & {
    messageCount?: number;
    lastMessagePreview?: string | null;
  })[];
}

interface ConversationDetailResponse {
  conversation: ConversationDTO;
  messages: MessageDTO[];
  supportRequests: SupportRequestDTO[];
}

const FILTERS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "pending", label: "Awaiting human" },
  { value: "resolved", label: "Resolved" },
];

export function ConversationsView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-conversations", filter],
    queryFn: () =>
      api<ConversationListResponse>(
        filter === "all"
          ? "/api/admin/conversations"
          : `/api/admin/conversations?status=${filter}`
      ),
    refetchInterval: 30_000,
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["admin-conversation", selectedId],
    queryFn: () => api<ConversationDetailResponse>(`/api/admin/conversations/${selectedId}`),
    enabled: !!selectedId,
  });

  const statusMutation = useMutation({
    mutationFn: (variables: { id: string; status: string }) =>
      api<{ conversation: ConversationDTO }>(`/api/admin/conversations/${variables.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: variables.status }),
      }),
    onSuccess: () => {
      toast({ title: "Conversation updated" });
      void queryClient.invalidateQueries({ queryKey: ["admin-conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-conversation"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "Update failed", description: error.message });
    },
  });

  const conversations = data?.conversations ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-[170px]">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            {FILTERS.map((entry) => (
              <SelectItem key={entry.value} value={entry.value}>
                {entry.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground">{conversations.length} shown</p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-sm text-muted-foreground">Could not load conversations.</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : conversations.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <MessagesSquare className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              No conversations match this filter yet.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <button
                onClick={() => setSelectedId(conversation.id)}
                className={cn(
                  "w-full rounded-xl border bg-card p-4 text-left shadow-sm transition-all hover:border-primary/40 hover:shadow",
                  selectedId === conversation.id && "border-primary/60 ring-1 ring-primary/20"
                )}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground">
                    <UserRound className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">
                        {conversation.customerName ?? "Guest customer"}
                      </p>
                      <StatusPill status={conversation.status} map={CONVERSATION_STATUS} />
                      {conversation.handoffRequested && (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                          Human requested
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm text-muted-foreground">
                      {conversation.lastMessagePreview ?? "No messages"}
                    </p>
                  </div>
                  <div className="hidden shrink-0 text-right sm:block">
                    <p className="text-xs font-medium text-muted-foreground">
                      {conversation.messageCount} messages
                    </p>
                    <p className="text-[11px] text-muted-foreground/70">
                      {formatDateTime(conversation.lastActivityAt)}
                    </p>
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Thread viewer */}
      <Sheet open={!!selectedId} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-xl">
          <SheetHeader className="pb-0">
            <SheetTitle className="flex items-center gap-2">
              <UserRoundCog className="h-5 w-5 text-muted-foreground" />
              {detail?.conversation.customerName ?? "Guest customer"}
            </SheetTitle>
            <SheetDescription className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs">{selectedId}</span>
              <StatusPill
                status={detail?.conversation.status ?? "open"}
                map={CONVERSATION_STATUS}
              />
            </SheetDescription>
          </SheetHeader>

          {detail && (
            <div className="space-y-4 pt-4">
              {/* Customer info */}
              <div className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                <p>
                  <span className="font-medium text-foreground">Customer:</span>{" "}
                  {detail.conversation.customerName ?? "not provided"}
                </p>
                <p>
                  <span className="font-medium text-foreground">Email:</span>{" "}
                  {detail.conversation.customerEmail ?? "not provided"}
                </p>
                <p>
                  <span className="font-medium text-foreground">Started:</span>{" "}
                  {formatDateTime(detail.conversation.createdAt)}
                </p>
                <p>
                  <span className="font-medium text-foreground">Last activity:</span>{" "}
                  {formatDateTime(detail.conversation.lastActivityAt)}
                </p>
              </div>

              {/* Status control */}
              <div className="flex items-center gap-2">
                <Select
                  value={detail.conversation.status}
                  onValueChange={(value) =>
                    statusMutation.mutate({
                      id: detail.conversation.id,
                      status: value,
                    })
                  }
                >
                  <SelectTrigger className="w-[190px]" aria-label="Conversation status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="pending">Awaiting human</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
                {statusMutation.isPending && (
                  <span className="text-xs text-muted-foreground">Updating...</span>
                )}
              </div>

              {/* Handoff trail */}
              {detail.conversation.handoffRequested && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                  <p className="text-xs font-medium text-amber-800">
                    Human support requested ({detail.conversation.handoffStatus ?? "requested"})
                  </p>
                  {detail.supportRequests.length > 0 && (
                    <ul className="mt-1.5 space-y-1">
                      {detail.supportRequests.map((request) => (
                        <li key={request.id} className="text-xs text-amber-800/90">
                          <StatusPill status={request.status} map={SUPPORT_STATUS} />
                          {request.reason ? ` - ${request.reason}` : ""}
                          <span className="ml-1 text-amber-700/60">
                            {formatDateTime(request.createdAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Message thread */}
              <div className="chat-scroll space-y-3 rounded-lg border p-4 max-h-[50vh] overflow-y-auto">
                {detailLoading && <Skeleton className="h-24 w-full" />}
                {detail.messages.map((message) => {
                  if (message.role === "system") {
                    return (
                      <p
                        key={message.id}
                        className="text-center text-[11px] text-muted-foreground"
                      >
                        {message.content}
                      </p>
                    );
                  }
                  const isCustomer = message.role === "customer";
                  const Icon = isCustomer ? UserRound : Bot;
                  return (
                    <div
                      key={message.id}
                      className={cn("flex gap-2", isCustomer ? "justify-end" : "justify-start")}
                    >
                      {!isCustomer && (
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <div
                        className={cn(
                          "max-w-[80%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm",
                          isCustomer ? "bg-primary text-primary-foreground" : "bg-muted"
                        )}
                      >
                        {message.content}
                        {message.source && !isCustomer && (
                          <span className="mt-1 block text-[10px] text-muted-foreground/70">
                            {message.source === "ai"
                              ? "AI-generated reply"
                              : message.source === "faq"
                                ? "Deterministic FAQ match (no AI)"
                                : "Mock response provider (no real AI)"}
                          </span>
                        )}
                        <span
                          className={cn(
                            "mt-1 block text-[10px]",
                            isCustomer ? "text-primary-foreground/70" : "text-muted-foreground/70"
                          )}
                        >
                          {formatDateTime(message.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
