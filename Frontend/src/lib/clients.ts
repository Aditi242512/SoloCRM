import { differenceInDays, format } from "date-fns";

export type Client = {
  id: string;
  user_id: string;
  name: string;
  business: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  tags: string[] | null;
  last_contact: string | null;
  created_at: string;
};

export const FOLLOWUP_THRESHOLD_DAYS = 14;

export function isFollowUpNeeded(last_contact: string | null): boolean {
  if (!last_contact) return true;
  return differenceInDays(new Date(), new Date(last_contact)) > FOLLOWUP_THRESHOLD_DAYS;
}

export function daysSince(date: string | null): number | null {
  if (!date) return null;
  return differenceInDays(new Date(), new Date(date));
}

export function fmtDate(d: string | null): string {
  if (!d) return "—";
  return format(new Date(d), "MMM d, yyyy");
}
