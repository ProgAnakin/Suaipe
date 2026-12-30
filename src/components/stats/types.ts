import { products } from "@/data/products";
import { getStoreById } from "@/data/stores";
import { downloadTextFile, toCsv } from "@/lib/csv";

// ─── Domain types ─────────────────────────────────────────────────────────────

export interface QuizSession {
  id: string;
  email: string;
  nome?: string | null;
  cognome?: string | null;
  matched_product_id: string;
  /** the name the customer was shown, saved with the lead (survives renames and deleted products) */
  product_name?: string | null;
  match_percent: number;
  created_at: string;
  store_id: string | null;
  email_sent?: boolean | null;
  discount_code?: string | null;
  code_redeemed?: boolean | null;
}

export interface DayCount {
  day: string;
  date: string;
  count: number;
}

export interface StoreStat {
  id: string;
  count: number;
  /** the latest sign-up of the period */
  last: string;
}

export interface ProductStat {
  id: string;
  name: string;
  count: number;
  percent: number;
  avgMatch?: number;
}

export interface FunnelCounts {
  started: number;
  resultShown: number;
  claimed: number;
}

export type AuthStep = "login" | "mfa" | "enroll" | "dashboard";

// ─── Utilities ────────────────────────────────────────────────────────────────

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function productName(id: string): string {
  return products.find((p) => p.id === id)?.name ?? id;
}

/** The product of a lead: the name saved with it, else the bundled demo catalogue, else the id. */
export function sessionProductName(s: Pick<QuizSession, "matched_product_id" | "product_name">): string {
  return s.product_name?.trim() || productName(s.matched_product_id);
}

export function storeName(id: string | null): string {
  if (!id) return "—";
  return getStoreById(id)?.shortName ?? id;
}

// ─── Date-range helpers (YYYY-MM-DD) ──────────────────────────────────────────

/** A Date as YYYY-MM-DD in the VIEWER'S time zone (toISOString() would give the UTC day). */
export function ymdLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Today as a date string (YYYY-MM-DD), local time. */
export function todayStr(): string {
  return ymdLocal(new Date());
}

/** The date `n` days ago as a date string, local time. */
export function daysAgoStr(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return ymdLocal(d);
}

/** The first day of the current month as a date string, local time. */
export function startOfMonthStr(): string {
  const d = new Date();
  d.setDate(1);
  return ymdLocal(d);
}

/** One column per day from `from` to `to` (or today, if that comes first); null when there are too many to draw or no first day. */
export function dayColumns(times: string[], from: string, to: string): DayCount[] | null {
  const end = !to || to > todayStr() ? todayStr() : to;
  if (!from || end < from) return null;
  const perDay = new Map<string, number>();
  for (const t of times) { const day = ymdLocal(new Date(t)); perDay.set(day, (perDay.get(day) ?? 0) + 1); }
  const [y, m, d] = from.split("-").map(Number), days: DayCount[] = [];
  for (let day = new Date(y, m - 1, d); ymdLocal(day) <= end; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    if (days.length === MAX_COLUMNS) return null;
    days.push({ day: DAY_LABELS[day.getDay()], date: ymdLocal(day), count: perDay.get(ymdLocal(day)) ?? 0 });
  }
  return days;
}
const MAX_COLUMNS = 31;

export function exportCSV(
  sessions: QuizSession[],
  fromDate?: string,
  toDate?: string,
): void {
  const header = ["First name", "Last name", "Email", "Product", "Match %", "Store", "Date"];
  const rows = sessions.map((s) => [
    s.nome ?? "",
    s.cognome ?? "",
    s.email,
    sessionProductName(s),
    s.match_percent,
    storeName(s.store_id),
    new Date(s.created_at).toLocaleString("en-GB"),
  ]);
  const suffix = fromDate && toDate ? `_${fromDate}_to_${toDate}` : "";
  downloadTextFile(`suaipe${suffix}_${new Date().toISOString().slice(0, 10)}.csv`, toCsv([header, ...rows], ";"));
}
