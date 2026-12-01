"use client";

/**
 * SmartSupport AI - admin Analytics.
 * Real volume charts, status distribution and reply-source breakdown,
 * all computed from stored messages and conversations.
 */

import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format } from "date-fns";
import { api } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface AnalyticsDTO {
  rangeDays: number;
  daily: {
    date: string;
    customerMessages: number;
    botMessages: number;
    conversations: number;
  }[];
  statusCounts: { open: number; pending: number; resolved: number };
  replySources: { ai: number; faq: number; mock: number; other: number };
  totals: { messages: number; conversations: number; avgMessagesPerConversation: number };
}

const STATUS_COLORS = { open: "#10b981", pending: "#f59e0b", resolved: "#a1a1aa" };
const SOURCE_COLORS = { ai: "#10b981", faq: "#14b8a6", mock: "#f59e0b", other: "#a1a1aa" };

function shortDay(date: string): string {
  try {
    return format(new Date(`${date}T00:00:00`), "MMM d");
  } catch {
    return date;
  }
}

export function AnalyticsView() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-analytics"],
    queryFn: () => api<AnalyticsDTO>("/api/admin/analytics"),
    refetchInterval: 60_000,
  });

  if (isError) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm text-muted-foreground">Could not load analytics.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-72 w-full" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const statusData = [
    { name: "Open", key: "open" as const, value: data.statusCounts.open },
    { name: "Awaiting human", key: "pending" as const, value: data.statusCounts.pending },
    { name: "Resolved", key: "resolved" as const, value: data.statusCounts.resolved },
  ].filter((entry) => entry.value > 0);

  const sourceData = [
    { name: "AI answers", value: data.replySources.ai, key: "ai" as const },
    { name: "FAQ matches", value: data.replySources.faq, key: "faq" as const },
    { name: "Mock provider", value: data.replySources.mock, key: "mock" as const },
    { name: "Greetings/other", value: data.replySources.other, key: "other" as const },
  ];

  const totalConversations = data.totals.conversations;

  return (
    <div className="space-y-6">
      {/* Totals */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="shadow-sm">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">Messages (last {data.rangeDays} days)</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{data.totals.messages}</p>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">Conversations (all time)</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{totalConversations}</p>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">Avg messages / conversation</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">
              {data.totals.avgMessagesPerConversation}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Daily volume */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Daily volume (last {data.rangeDays} days)</CardTitle>
          <CardDescription>Customer vs assistant messages, plus new conversations.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.daily.map((entry) => ({ ...entry, label: shortDay(entry.date) }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={28} />
                <Tooltip
                  contentStyle={{ borderRadius: 10, border: "1px solid #e4e4e7", fontSize: 12 }}
                  formatter={(value: number | string, name: string) => [value, name]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="customerMessages"
                  name="Customer messages"
                  stroke="#059669"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="botMessages"
                  name="Assistant messages"
                  stroke="#0d9488"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="conversations"
                  name="New conversations"
                  stroke="#71717a"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Status distribution */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Conversation status (all time)</CardTitle>
            <CardDescription>Where every conversation currently stands.</CardDescription>
          </CardHeader>
          <CardContent>
            {totalConversations === 0 ? (
              <p className="flex h-56 items-center justify-center text-sm text-muted-foreground">
                No conversations yet - start chatting from the customer view.
              </p>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {statusData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={STATUS_COLORS[entry.key]}
                        />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e4e4e7", fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Reply sources */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">How replies were produced (last {data.rangeDays} days)</CardTitle>
            <CardDescription>Honest breakdown: AI, deterministic FAQ matches, or mock provider replies.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sourceData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} interval={0} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={28} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e4e4e7", fontSize: 12 }} />
                  <Bar dataKey="value" name="Replies" radius={[6, 6, 0, 0]}>
                    {sourceData.map((entry) => (
                      <Cell key={entry.key} fill={SOURCE_COLORS[entry.key]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
