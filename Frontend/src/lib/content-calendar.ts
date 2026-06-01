import { format, isValid, parseISO } from "date-fns";

export type ContentCalendarRow = {
  id: string;
  user_id: string;
  platform: string;
  title: string;
  content: string;
  scheduled_date: string | null;
  status: string;
  created_at: string;
};

export function parseScheduledDate(dateStr: string): string | null {
  const trimmed = dateStr.trim();
  if (!trimmed) return null;
  const iso = parseISO(trimmed);
  if (isValid(iso)) return format(iso, "yyyy-MM-dd");
  const fallback = new Date(trimmed);
  if (isValid(fallback)) return format(fallback, "yyyy-MM-dd");
  return null;
}

export function fmtScheduledDate(d: string | null): string {
  if (!d) return "—";
  const iso = parseISO(d);
  if (isValid(iso)) return format(iso, "MMM d, yyyy");
  return d;
}

export function contentPreview(text: string, maxLen = 120): string {
  const t = text.trim();
  if (t.length <= maxLen) return t;
  return `${t.slice(0, maxLen)}…`;
}
