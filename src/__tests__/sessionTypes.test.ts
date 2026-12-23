import { describe, expect, it } from "vitest";
import { canResendEmail, hoursUntilExpiry, isCodeExpired, type Session } from "@/components/manager/sessions/types";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const session = (over: Partial<Session>): Session => ({
  id: "1", email: "a@example.com", nome: null, cognome: null, matched_product_id: "p", product_name: null, match_percent: 80,
  email_sent: false, discount_code: null, created_at: hoursAgo(1), email_reserved_at: null, store_id: "milano",
  code_redeemed: false, code_redeemed_at: null, ...over,
});

describe("a code is good for 24 hours from the e-mail that carried it", () => {
  it("counts from the sending when the e-mail left hours after the quiz", () => {
    const late = session({ created_at: hoursAgo(26), email_sent: true, email_reserved_at: hoursAgo(5), discount_code: "SUP-1" });
    expect(isCodeExpired(late)).toBe(false);
    expect(hoursUntilExpiry(late)).toBe(19);
    expect(isCodeExpired({ ...late, email_reserved_at: hoursAgo(25) })).toBe(true);
  });
  it("counts from the quiz when no e-mail left, or for leads older than the column", () => {
    expect(isCodeExpired(session({ created_at: hoursAgo(26), email_reserved_at: hoursAgo(5) }))).toBe(true);
    expect(isCodeExpired(session({ created_at: hoursAgo(26), email_sent: true, email_reserved_at: undefined }))).toBe(true);
    expect(isCodeExpired(session({ created_at: hoursAgo(23), email_sent: true }))).toBe(false);
  });
});

describe("which sessions offer a resend", () => {
  it("only the ones whose e-mail did not leave, within the 24 hours the database accepts", () => {
    expect(canResendEmail(session({}))).toBe(true);
    expect(canResendEmail(session({ discount_code: "SUP-1" }))).toBe(true);
    expect(canResendEmail(session({ email_sent: true }))).toBe(false);
    expect(canResendEmail(session({ created_at: hoursAgo(0.05) }))).toBe(false); // still processing
    expect(canResendEmail(session({ created_at: hoursAgo(24.1) }))).toBe(false);
  });
});
