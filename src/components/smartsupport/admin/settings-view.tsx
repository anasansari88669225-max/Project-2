"use client";

/**
 * SmartSupport AI - admin Business Settings.
 * Profile, contact info, hours, policies, pricing and custom
 * instructions. Everything here becomes the AI's context.
 */

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { api } from "@/lib/api-client";
import type { BusinessDTO } from "@/lib/dto";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

interface HoursRow {
  day: string;
  hours: string;
  enabled: boolean;
}

interface FormState {
  name: string;
  description: string;
  email: string;
  phone: string;
  address: string;
  timezone: string;
  welcomeMessage: string;
  hours: HoursRow[];
  shippingPolicy: string;
  returnPolicy: string;
  pricingInfo: string;
  customInstructions: string;
}

function parseHours(json: string | null | undefined): HoursRow[] {
  try {
    const parsed = json ? (JSON.parse(json) as { day: string; hours: string }[]) : [];
    return DAYS.map((day) => {
      const entry = parsed.find((row) => row.day === day);
      return { day, hours: entry?.hours ?? "9:00 - 18:00", enabled: !!entry };
    });
  } catch {
    return DAYS.map((day) => ({ day, hours: "9:00 - 18:00", enabled: false }));
  }
}

function defaultForm(business: BusinessDTO | undefined): FormState {
  return {
    name: business?.name ?? "",
    description: business?.description ?? "",
    email: business?.email ?? "",
    phone: business?.phone ?? "",
    address: business?.address ?? "",
    timezone: business?.timezone ?? "UTC",
    welcomeMessage: business?.settings?.welcomeMessage ?? "",
    hours: parseHours(business?.settings?.businessHours),
    shippingPolicy: business?.settings?.shippingPolicy ?? "",
    returnPolicy: business?.settings?.returnPolicy ?? "",
    pricingInfo: business?.settings?.pricingInfo ?? "",
    customInstructions: business?.settings?.customInstructions ?? "",
  };
}

export function SettingsView() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-business"],
    queryFn: () => api<{ business: BusinessDTO }>("/api/admin/business"),
  });

  // The form is derived from server data until the user edits anything
  // (a "draft" then takes precedence). No state-sync effects needed.
  const base = data ? defaultForm(data.business) : null;
  const form = draft ?? base;

  const saveMutation = useMutation({
    mutationFn: (payload: FormState) => {
      const hoursJson = JSON.stringify(
        payload.hours
          .filter((row) => row.enabled)
          .map((row) => ({ day: row.day, hours: row.hours }))
      );
      return api("/api/admin/business", {
        method: "PUT",
        body: JSON.stringify({
          name: payload.name,
          description: payload.description || undefined,
          email: payload.email || undefined,
          phone: payload.phone || undefined,
          address: payload.address || undefined,
          timezone: payload.timezone || undefined,
          settings: {
            welcomeMessage: payload.welcomeMessage || undefined,
            businessHours: hoursJson,
            shippingPolicy: payload.shippingPolicy || undefined,
            returnPolicy: payload.returnPolicy || undefined,
            pricingInfo: payload.pricingInfo || undefined,
            customInstructions: payload.customInstructions || undefined,
          },
        }),
      });
    },
    onSuccess: async () => {
      toast({ title: "Business settings saved" });
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["admin-business"] });
      setDraft(null);
      void queryClient.invalidateQueries({ queryKey: ["chat-config"] });
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  if (isError) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm text-muted-foreground">Could not load business settings.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (isLoading || !form) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton key={index} className="h-48 w-full" />
        ))}
      </div>
    );
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    if (!form) return;
    setDraft({ ...form, [key]: value });
  };

  const updateHours = (index: number, patch: Partial<HoursRow>) => {
    if (!form) return;
    const hours = [...form.hours];
    hours[index] = { ...hours[index], ...patch };
    setDraft({ ...form, hours });
  };

  function submit() {
    if (!form) return;
    if (form.name.trim().length < 2) {
      setError("Business name must be at least 2 characters.");
      return;
    }
    setError(null);
    saveMutation.mutate(form);
  }

  return (
    <div className="space-y-6 pb-4">
      {/* Profile */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Business profile</CardTitle>
          <CardDescription>Identity shown in the chat header and storefront.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="b-name">Business name</Label>
            <Input id="b-name" value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={120} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="b-timezone">Timezone</Label>
            <Input id="b-timezone" value={form.timezone} onChange={(e) => set("timezone", e.target.value)} placeholder="America/Los_Angeles" maxLength={60} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="b-desc">Description</Label>
            <Textarea id="b-desc" value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} maxLength={2000} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="b-email">Contact email</Label>
            <Input id="b-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} maxLength={120} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="b-phone">Contact phone</Label>
            <Input id="b-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} maxLength={40} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="b-address">Address</Label>
            <Input id="b-address" value={form.address} onChange={(e) => set("address", e.target.value)} maxLength={300} />
          </div>
        </CardContent>
      </Card>

      {/* Chat behavior */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Chat behavior</CardTitle>
          <CardDescription>The first message customers see in the widget.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="b-welcome">Welcome message</Label>
            <Textarea id="b-welcome" value={form.welcomeMessage} onChange={(e) => set("welcomeMessage", e.target.value)} rows={2} maxLength={1000} />
          </div>
        </CardContent>
      </Card>

      {/* Hours */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Business hours</CardTitle>
          <CardDescription>Uncheck a day to mark it closed.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2.5 sm:grid-cols-2">
          {form.hours.map((row, index) => (
            <div key={row.day} className="flex items-center gap-3 rounded-lg border px-3 py-2">
              <Checkbox
                id={`hours-${row.day}`}
                checked={row.enabled}
                onCheckedChange={(checked) => updateHours(index, { enabled: checked === true })}
              />
              <Label htmlFor={`hours-${row.day}`} className="w-24 shrink-0 text-sm font-normal">
                {row.day}
              </Label>
              <Input
                value={row.hours}
                disabled={!row.enabled}
                onChange={(event) => updateHours(index, { hours: event.target.value })}
                className="h-8 flex-1"
                maxLength={40}
                placeholder="9:00 - 18:00"
              />
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Policies & knowledge */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Policies and knowledge</CardTitle>
          <CardDescription>
            Sent to the AI as context. The assistant is instructed to answer only from these facts.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="b-shipping">Shipping policy</Label>
            <Textarea id="b-shipping" value={form.shippingPolicy} onChange={(e) => set("shippingPolicy", e.target.value)} rows={3} maxLength={8000} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="b-returns">Return policy</Label>
            <Textarea id="b-returns" value={form.returnPolicy} onChange={(e) => set("returnPolicy", e.target.value)} rows={3} maxLength={8000} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="b-pricing">Pricing information</Label>
            <Textarea id="b-pricing" value={form.pricingInfo} onChange={(e) => set("pricingInfo", e.target.value)} rows={3} maxLength={8000} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="b-instructions">Custom instructions for the AI</Label>
            <Textarea id="b-instructions" value={form.customInstructions} onChange={(e) => set("customInstructions", e.target.value)} rows={3} maxLength={8000} placeholder="Tone of voice, escalation rules, ..." />
          </div>
        </CardContent>
      </Card>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex items-center gap-3">
        <Button onClick={submit} disabled={saveMutation.isPending}>
          <Save className="h-4 w-4" />
          {saveMutation.isPending ? "Saving..." : "Save all settings"}
        </Button>
        {saveMutation.isSuccess && <span className="text-sm text-muted-foreground">Saved</span>}
      </div>
    </div>
  );
}
