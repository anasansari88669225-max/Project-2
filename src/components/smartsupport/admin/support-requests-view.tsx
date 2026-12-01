"use client";

/**
 * SmartSupport AI - human support escalation queue.
 * Read, acknowledge and resolve requests created from the customer widget.
 */

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Headset } from "lucide-react";
import { api } from "@/lib/api-client";
import type { SupportRequestDTO } from "@/lib/dto";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SUPPORT_STATUS, StatusPill, formatDateTime } from "../shared/format";

interface SupportListResponse {
  supportRequests: (SupportRequestDTO & {
    conversation?: {
      customerName: string | null;
      customerEmail: string | null;
      status: string;
      lastActivityAt: string;
    };
  })[];
}

const FILTERS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "acknowledged", label: "Acknowledged" },
  { value: "resolved", label: "Resolved" },
] as const;

type StatusFilter = (typeof FILTERS)[number]["value"];

export function SupportRequestsView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<StatusFilter>("all");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-support-requests", filter],
    queryFn: () =>
      api<SupportListResponse>(
        filter === "all"
          ? "/api/admin/support-requests"
          : `/api/admin/support-requests?status=${filter}`
      ),
    refetchInterval: 30_000,
  });

  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "acknowledged" | "resolved" }) =>
      api(`/api/admin/support-requests/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      toast({ title: "Support request updated" });
      void queryClient.invalidateQueries({ queryKey: ["admin-support-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-conversation"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "Update failed", description: error.message });
    },
  });

  const requests = data?.supportRequests ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((entry) => (
          <Button
            key={entry.value}
            size="sm"
            variant={filter === entry.value ? "default" : "outline"}
            onClick={() => setFilter(entry.value)}
          >
            {entry.label}
          </Button>
        ))}
        <p className="ml-auto text-sm text-muted-foreground">{requests.length} shown</p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-sm text-muted-foreground">Could not load support requests.</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : requests.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <Headset className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              No support requests match this filter yet.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-3">
          {requests.map((request) => (
            <li key={request.id}>
              <Card className="shadow-sm">
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill status={request.status} map={SUPPORT_STATUS} />
                      <span className="text-sm font-medium">
                        {request.conversation?.customerName ?? "Guest customer"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {request.conversation?.customerEmail ?? "no email"}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {request.reason ?? "No reason provided"}
                    </p>
                    <p className="text-[11px] text-muted-foreground/70">
                      Requested {formatDateTime(request.createdAt)} · thread {request.conversationId}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {request.status === "pending" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={update.isPending}
                        onClick={() =>
                          update.mutate({ id: request.id, status: "acknowledged" })
                        }
                      >
                        Acknowledge
                      </Button>
                    )}
                    {request.status !== "resolved" && (
                      <Button
                        size="sm"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ id: request.id, status: "resolved" })}
                      >
                        Resolve
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
