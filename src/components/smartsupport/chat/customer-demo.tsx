"use client";

/**
 * SmartSupport AI - customer demo view.
 * A simulated storefront ("your website") that hosts the chat widget,
 * loading real business data from the API.
 */

import { useQuery } from "@tanstack/react-query";
import { Clock, Mail, MapPin, Phone, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { api } from "@/lib/api-client";
import { ChatWidget } from "./chat-widget";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

interface ChatConfig {
  business: {
    id: string;
    name: string;
    description: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    timezone: string;
  };
  welcomeMessage: string | null;
  businessHours: string | null;
  ai: { configured: boolean; provider: string; label: string };
}

function HoursTable({ hoursJson }: { hoursJson: string | null }) {
  let rows: { day: string; hours: string }[] = [];
  try {
    const parsed = hoursJson ? JSON.parse(hoursJson) : [];
    if (Array.isArray(parsed)) rows = parsed as { day: string; hours: string }[];
  } catch {
    rows = [];
  }
  if (rows.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
      {rows.map((row) => (
        <div key={row.day} className="flex items-baseline justify-between border-b border-dashed border-border/70 py-0.5">
          <span className="mr-3 text-muted-foreground">{row.day}</span>
          <span className={row.hours === "Closed" ? "text-muted-foreground/60" : "font-medium"}>
            {row.hours}
          </span>
        </div>
      ))}
    </div>
  );
}

export function CustomerDemo() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["chat-config"],
    queryFn: () => api<ChatConfig>("/api/chat/config"),
  });

  if (isError) {
    return (
      <div className="px-4 py-16 text-center text-muted-foreground">
        Could not load the business configuration. Please refresh the page.
      </div>
    );
  }

  const business = data?.business;

  return (
    <section className="relative">
      {/* Simulated "merchant website" hero */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-10 pb-16">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] items-start">
          <div>
            <Badge variant="outline" className="mb-4 gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Live customer view
            </Badge>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
              AI customer support that actually knows{" "}
              <span className="text-primary">{business?.name ?? "your business"}</span>
            </h1>
            <p className="mt-4 max-w-xl text-muted-foreground leading-relaxed">
              This page simulates a business website with the SmartSupport AI chat widget
              installed. Open the chat bubble in the bottom-right corner and ask anything -
              shipping, returns, business hours - the assistant answers from the business&apos;s
              saved knowledge, never inventing facts.
            </p>
            <ul className="mt-6 grid gap-2.5 text-sm text-muted-foreground">
              <li className="flex items-center gap-2.5">
                <Zap className="h-4 w-4 text-primary" />
                Instant answers from your stored FAQs and knowledge base
              </li>
              <li className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Strictly no invented prices, policies, or availability
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-primary" />
                One-tap escalation to a human team member
              </li>
            </ul>
          </div>

          {/* Storefront preview card */}
          <div className="rounded-2xl border bg-card shadow-sm">
            {isLoading ? (
              <div className="space-y-3 p-6">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : (
              <div className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                      {(business?.name ?? "?").slice(0, 1)}
                    </div>
                    <div>
                      <p className="font-semibold leading-tight">{business?.name}</p>
                      <p className="text-xs text-muted-foreground">Online store</p>
                    </div>
                  </div>
                  <Badge
                    variant={data?.ai.configured ? "default" : "secondary"}
                    className="rounded-full"
                  >
                    {data?.ai.configured ? "AI connected" : "Mock provider"}
                  </Badge>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  {business?.description}
                </p>

                <div className="mt-5 space-y-2 text-sm">
                  {business?.phone && (
                    <p className="flex items-center gap-2.5 text-muted-foreground">
                      <Phone className="h-4 w-4 shrink-0 text-primary" /> {business.phone}
                    </p>
                  )}
                  {business?.email && (
                    <p className="flex items-center gap-2.5 text-muted-foreground">
                      <Mail className="h-4 w-4 shrink-0 text-primary" /> {business.email}
                    </p>
                  )}
                  {business?.address && (
                    <p className="flex items-center gap-2.5 text-muted-foreground">
                      <MapPin className="h-4 w-4 shrink-0 text-primary" /> {business.address}
                    </p>
                  )}
                  <p className="flex items-center gap-2.5 text-muted-foreground">
                    <Clock className="h-4 w-4 shrink-0 text-primary" />
                    Business hours
                  </p>
                </div>

                <div className="mt-3 rounded-xl bg-muted/60 p-4">
                  <HoursTable hoursJson={data?.businessHours ?? null} />
                  {business?.timezone && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Timezone: {business.timezone} - edit everything in the Admin Dashboard
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* The floating chat widget itself */}
      <ChatWidget config={data ?? null} />
    </section>
  );
}
