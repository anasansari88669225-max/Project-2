/**
 * SmartSupport AI - shared client-side formatting helpers.
 */

import { format, formatDistanceToNow, isToday, isYesterday } from "date-fns";

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (isToday(date)) return `Today, ${format(date, "HH:mm")}`;
  if (isYesterday(date)) return `Yesterday, ${format(date, "HH:mm")}`;
  return format(date, "MMM d, yyyy HH:mm");
}

export function formatRelative(iso: string): string {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true });
  } catch {
    return iso;
  }
}

export const CONVERSATION_STATUS: Record<
  string,
  { label: string; className: string }
> = {
  open: {
    label: "Open",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  pending: {
    label: "Awaiting human",
    className: "bg-amber-50 text-amber-700 border-amber-200",
  },
  resolved: {
    label: "Resolved",
    className: "bg-zinc-100 text-zinc-600 border-zinc-200",
  },
};

export const SUPPORT_STATUS: Record<string, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-amber-50 text-amber-700 border-amber-200" },
  acknowledged: { label: "Acknowledged", className: "bg-sky-50 text-sky-700 border-sky-200" },
  resolved: { label: "Resolved", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

export function StatusPill({ status, map }: { status: string; map: Record<string, { label: string; className: string }> }) {
  const entry = map[status] ?? { label: status, className: "bg-muted text-muted-foreground border-border" };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${entry.className}`}
    >
      {entry.label}
    </span>
  );
}
