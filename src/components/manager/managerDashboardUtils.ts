// Pure helpers, type aliases and constants for the Manager Dashboard.
// Kept out of ManagerDashboard.tsx so the component file stays focused on
// state and rendering. Nothing here touches React or component state.

import { STORES } from "@/data/stores";

// ── Per-product override maps (product_id → value) ───────────────────────────
/** product_id → active boolean, loaded from Supabase */
export type SettingsMap = Record<string, boolean>;
/** product_id → price override string */
export type PriceMap = Record<string, string>;
/** product_id → custom image URL */
export type ImageMap = Record<string, string>;
/** product_id → YouTube video URL */
export type VideoMap = Record<string, string>;
/** product_id → discount percent (5 | 8 | 10) */
export type DiscountMap = Record<string, number>;
/** product_id → FAQ data */
export type FaqMap = Record<string, FaqData>;
/** product_id → updated_at ISO string */
export type UpdatedAtMap = Record<string, string>;

/** The three questions and answers a store may put in its e-mail instead of the catalogue's. */
export interface FaqData {
  q1: string; a1: string;
  q2: string; a2: string;
  q3: string; a3: string;
}

/** The questions the e-mail uses today when the store has none of its own: writing one replaces them all, so they are shown to be edited. */
export const faqOfProduct = (faq: Array<{ q: string; a: string }> = []): FaqData => {
  const at = (i: number) => faq[i] ?? { q: "", a: "" };
  return { q1: at(0).q, a1: at(0).a, q2: at(1).q, a2: at(1).a, q3: at(2).q, a3: at(2).a };
};

/** The discount percentages a manager can assign per product per store. */
export const DISCOUNT_OPTIONS = [5, 8, 10] as const;
export type DiscountOption = typeof DISCOUNT_OPTIONS[number];

/** One pending undo of a product activation toggle. */
export interface UndoEntry {
  productId: string;
  restoredValue: boolean;
}

/** A single row of the manager audit log. */
export interface AuditLogEntry {
  id: string;
  created_at: string;
  action: string | null;
  product_id: string | null;
  old_active: boolean | null;
  new_active: boolean | null;
  store_id: string | null;
  user_id: string | null;
  user_email: string | null;
}

// ── Formatters & validators ──────────────────────────────────────────────────

/** Format a timestamp as "today", "yesterday", "X days ago", "X weeks ago". */
export function formatUpdatedAt(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffDays = Math.floor(diffMs / 86_400_000);
  if (diffDays === 0) return "today";
  if (diffDays === 1) return "yesterday";
  if (diffDays < 14) return `${diffDays} days ago`;
  const weeks = Math.floor(diffDays / 7);
  return `${weeks} weeks ago`;
}

/** Validate price formats: "€49,00", "49.00", "49,00", "€49" — more than zero. Empty = allowed (clearing). */
export function isValidPrice(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === "") return true;
  return /^€?\d+([.,]\d{1,2})?$/.test(trimmed) && /[1-9]/.test(trimmed);
}

/** As the kiosk and the e-mail show it: they print the text as it is, so "59" would be sold for "59". */
export function withCurrency(price: string): string {
  const trimmed = price.trim();
  return /^\d/.test(trimmed) ? `€${trimmed}` : trimmed;
}

const VIDEO_HOSTS = /^(?:[\w-]+\.)*(?:youtube\.com|youtube-nocookie\.com|youtu\.be|vimeo\.com)$/i;

/** The https address of a YouTube or Vimeo video ("youtu.be/…" and "http://…" are completed: kiosk and e-mail accept only https), or null. */
export function videoAddress(url: string): string | null {
  const trimmed = url.trim();
  const full = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed.replace(/^http:/i, "https:") : `https://${trimmed}`;
  try {
    const { protocol, hostname } = new URL(full);
    return protocol === "https:" && VIDEO_HOSTS.test(hostname) ? full : null;
  } catch {
    return null;
  }
}

/** Validate a video URL — must be a YouTube or Vimeo link. Empty = allowed (clearing). */
export function isValidVideoUrl(url: string): boolean {
  return url.trim() === "" || videoAddress(url) !== null;
}

/** Resolve a store_id to its short display name. */
export function auditStoreName(id: string | null): string {
  if (!id) return "—";
  return STORES.find((s) => s.id === id)?.shortName ?? id;
}
