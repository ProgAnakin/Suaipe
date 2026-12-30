import { products } from "@/data/products";
import { STORES } from "@/data/stores";

export interface Session {
  id: string;
  email: string;
  nome: string | null;
  cognome: string | null;
  matched_product_id: string;
  /** the name the customer was shown, saved with the lead (survives renames and deleted products) */
  product_name: string | null;
  match_percent: number;
  email_sent: boolean | null;
  discount_code: string | null;
  created_at: string;
  /** when the e-mail was (last) handed to the provider */
  email_reserved_at?: string | null;
  store_id: string | null;
  code_redeemed: boolean;
  code_redeemed_at: string | null;
}

export type SessionKpi = Pick<
  Session,
  "id" | "email_sent" | "discount_code" | "created_at" | "email_reserved_at" | "code_redeemed"
>;

/** "resend" = what canResendEmail() says yes to */
export type StatusFilter = "all" | "sent" | "processing" | "no_email" | "failed" | "resend";

export const STATUS_WORDS: Record<Exclude<StatusFilter, "all">, string> = {
  sent: "E-mail sent", processing: "Being sent now", no_email: "Not sent, code ready", failed: "Not sent, no code", resend: "E-mail that can be sent again",
};

// Single source of truth for the column list — keeps the paginated list and
// CSV export in lockstep when the schema drifts.
export const SESSION_SELECT =
  "id, email, nome, cognome, matched_product_id, product_name, match_percent, email_sent, discount_code, created_at, email_reserved_at, store_id, code_redeemed, code_redeemed_at";

function productName(id: string): string {
  return products.find((p) => p.id === id)?.name ?? id;
}

/** The product of a lead: the name saved with it, else the bundled demo catalogue, else the id. */
export function sessionProductName(s: Pick<Session, "matched_product_id" | "product_name">): string {
  return s.product_name?.trim() || productName(s.matched_product_id);
}

export function storeName(id: string | null): string {
  if (!id) return "—";
  return STORES.find((s) => s.id === id)?.shortName ?? id;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("it-IT", {
    day: "2-digit", month: "2-digit", year: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });
}

export function getSessionStatus(s: SessionKpi): "sent" | "processing" | "no_email" | "failed" {
  if (s.email_sent) return "sent";
  const ageMin = (Date.now() - new Date(s.created_at).getTime()) / 60_000;
  if (ageMin < 5) return "processing";
  if (s.discount_code) return "no_email";
  return "failed";
}

/** What the customer's e-mail says, in every language. A per-device setting used to change only what this screen showed. */
export const CODE_TTL_MS = 24 * 3_600_000;

/** The e-mail promises the code for 24 h "from receipt": one that was sent hours after the quiz counts from the sending. */
export function codeValidFrom(s: Pick<Session, "email_sent" | "created_at" | "email_reserved_at">): number {
  const created = new Date(s.created_at).getTime();
  return s.email_sent && s.email_reserved_at ? Math.max(created, new Date(s.email_reserved_at).getTime()) : created;
}

export function isCodeExpired(s: Pick<Session, "email_sent" | "created_at" | "email_reserved_at">): boolean {
  return Date.now() - codeValidFrom(s) > CODE_TTL_MS;
}

/** The database refuses to send an e-mail for a lead older than this (private.session_email_obstacle). */
export const RESEND_WINDOW_MS = 24 * 3_600_000;

export function canResendEmail(s: SessionKpi): boolean {
  const status = getSessionStatus(s);
  return (status === "failed" || status === "no_email") && Date.now() - new Date(s.created_at).getTime() < RESEND_WINDOW_MS;
}

/** What resend_session_email() answers when it does not send. */
export const RESEND_REFUSALS: Record<string, string> = {
  already_sent: "This e-mail has already been sent.",
  in_progress: "This e-mail is being sent right now — check again in a few minutes.",
  rate_limited: "This customer got another e-mail less than an hour ago. Try again later.",
  expired: "This sign-up is more than 24 hours old: its e-mail can no longer be sent.",
  unknown_session: "This sign-up no longer exists.",
  not_configured: "The e-mail webhook is missing or disabled in the database — see docs/runbook.md.",
};

export function hoursUntilExpiry(s: Session): number | null {
  const msLeft = (codeValidFrom(s) + CODE_TTL_MS) - Date.now();
  if (msLeft <= 0) return null;
  return Math.ceil(msLeft / 3_600_000);
}

/** The discount written in the code itself (SUP-XXXXXXXX##), or null when there is nothing to promise. */
export function codeDiscount(code: string | null): number | null {
  const m = /^SUP-[0-9A-Z]{8}(\d{2})$/.exec(code ?? "");
  return m && m[1] !== "00" ? Number(m[1]) : null;
}
