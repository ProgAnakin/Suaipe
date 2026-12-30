// Supabase Edge Function — triggered by Database Webhook on quiz_sessions INSERT
// Generates a unique discount code, sends the match email via Brevo,
// then updates the session row with the code and email_sent = true.
// Deploy: supabase functions deploy on-session-created
//
// Required secrets (set via Supabase Dashboard → Edge Functions → Secrets):
//   BREVO_API_KEY             — from brevo.com
//   SUPABASE_URL              — auto-injected by Supabase runtime
//   SUPABASE_SERVICE_ROLE_KEY — auto-injected by Supabase runtime

import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// what the customer reads: the words and the page itself, shared with the preview in Manager → E-mail
import { buildEmail, emailLang, fillTemplate, safeUrl } from "./email.ts";

const BREVO_KEY        = Deno.env.get("BREVO_API_KEY") ?? "";
const SUPABASE_URL     = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY      = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ALLOWED_ORIGIN   = Deno.env.get("ALLOWED_ORIGIN") ?? "";
const SHEETS_WEBHOOK   = Deno.env.get("GOOGLE_SHEETS_WEBHOOK_URL") ?? "";
// Shared secret for the Supabase Database Webhook. The function rejects
// requests that don't carry a matching x-webhook-secret header; unset, it rejects all of them.
const WEBHOOK_SECRET   = Deno.env.get("WEBHOOK_SECRET") ?? "";
// The clock of the CRM sheet's date column (the server runs on UTC)
const SHEETS_TIMEZONE  = Deno.env.get("SHEETS_TIMEZONE") || "Europe/Rome";
const EMAIL_SENDER     = Deno.env.get("EMAIL_SENDER") ?? "noreply@suaipe.app";
// Where a customer's "Reply" goes. Defaults to the sender (a verified, monitored-or-noreply mailbox of
// YOUR domain) — it used to be hard-coded to the product's own domain.
const EMAIL_REPLY_TO   = Deno.env.get("EMAIL_REPLY_TO") ?? EMAIL_SENDER;
// Deployed site origin used to absolutise root-relative product images
// ("/products/x.png") for the email. Defaults to the production Vercel domain;
// override with the SITE_URL secret if the deployment domain changes.
const SITE_URL         = (Deno.env.get("SITE_URL") ?? "https://suaipe.vercel.app").replace(/\/+$/, "");

if (!WEBHOOK_SECRET) {
  console.error("[on-session-created] WEBHOOK_SECRET is NOT set — the function will REJECT every request until it is configured.");
}

// Constant-time comparison to avoid timing oracles on the shared secret.
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length; // no early return: the length is not to be told either
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// Comma-separated list of emails that bypass the 1-email-per-hour rate limit.
// Set via Supabase secret WHITELIST_EMAILS. Remove when testing is complete.
const WHITELIST_EMAILS = new Set(
  (Deno.env.get("WHITELIST_EMAILS") ?? "").split(",")
    .map((e) => e.trim().toLowerCase()).filter(Boolean)
);

// Format: SUP-XXXXXXXX## — 8 uppercase hex chars (4 random bytes, 2^32 space, so
// enumeration is impractical) + the 2-digit discount % for at-a-glance readability.
// Kept INLINE: the tested reference is in
// supabase/functions/_shared/discountCode.ts (src/__tests__/discountCode.test.ts) —
// keep the two in sync if you ever change the format.
function genDiscountCode(discountPct: number): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `SUP-${hex}${String(clampDiscountPercent(discountPct)).padStart(2, "0")}`;
}

// The discount is whatever the STORE configured for the product — never a number the browser
// sent: the row's discount_percent arrives from the public anon key, so anyone could ask for 90 %.
// Tested reference: supabase/functions/_shared/discountCode.ts (keep in lockstep).
const DEFAULT_DISCOUNT_PERCENT = 5;
const MAX_DISCOUNT_PERCENT = 99; // the code carries it in two digits
function clampDiscountPercent(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  if (!Number.isFinite(n)) return DEFAULT_DISCOUNT_PERCENT;
  return Math.min(MAX_DISCOUNT_PERCENT, Math.max(0, Math.round(n)));
}

// A value that is safe to write into a spreadsheet cell: a first name of `=IMPORTXML(...)` would
// otherwise run as a formula inside the CRM sheet. Tested reference: _shared/discountCode.ts.
function sheetsSafe(value: unknown, max = 500): string {
  const text = String(value ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

// The name goes into the subject and the greeting of a mail sent by the SHOP to an address that anyone holding the public key may
// choose. It is therefore a name and nothing else: no links, digits or symbols, and never long enough to be a message.
function personName(value: unknown): string {
  return String(value ?? "").normalize("NFC").replace(/https?:\/\/\S*|www\.\S*|\S+\.\w{2,}\/\S*/gi, " ").replace(/[^\p{L}\p{M}'’.\- ]+/gu, " ").replace(/\.(?=\S)/g, " ").trim().split(/\s+/).slice(0, 4).join(" ").slice(0, 40).trim();
}

// ⚠ Synced copy — kept in lockstep with src/lib/validators.ts. Tests in
// src/__tests__/validators.test.ts cover both code paths.
const STORE_ID_RE = /^[a-z0-9][a-z0-9-]{1,49}$/;
function isValidStoreId(id: unknown): boolean {
  return typeof id === "string" && STORE_ID_RE.test(id);
}

interface ProductFacts { name: string; price: string; image: string; video: string; discountPct: number }

// What the store sells and at what discount, read from the catalogue — the kiosk shows the same
// numbers (per-store override first, then the global product).
async function readProductFacts(supabase: ReturnType<typeof createClient>, record: Record<string, unknown>): Promise<ProductFacts | null> {
  const productId = String(record.matched_product_id ?? "").trim();
  if (!productId) return null;
  const { data: cp, error: cpErr } = await supabase
    .from("custom_products")
    .select("name, price, image_url, video_url")
    .eq("id", productId)
    .maybeSingle();
  if (cpErr) throw new Error(`custom_products: ${cpErr.message}`); // "could not read" is not "does not exist"
  if (!cp) return null;
  let ps: Record<string, unknown> | null = null;
  if (record.store_id) {
    const { data, error } = await supabase
      .from("product_settings")
      .select("price_override, image_url, video_url, discount_percent")
      .eq("product_id", productId)
      .eq("store_id", String(record.store_id))
      .maybeSingle();
    if (error) throw new Error(`product_settings: ${error.message}`); // never the default discount by accident
    ps = data as Record<string, unknown> | null;
  }
  return {
    name:  String(cp.name ?? "").trim(),
    price: String(ps?.price_override || cp.price || "").trim(),
    image: String(ps?.image_url || cp.image_url || "").trim(),
    video: String(ps?.video_url || cp.video_url || "").trim(),
    discountPct: clampDiscountPercent(ps?.discount_percent),
  };
}

/** A read that fails once is tried again: the webhook does not come back, so giving up leaves the customer without an e-mail. */
async function loadProductFacts(supabase: ReturnType<typeof createClient>, record: Record<string, unknown>): Promise<ProductFacts | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await readProductFacts(supabase, record);
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((done) => setTimeout(done, attempt * 300));
    }
  }
}

serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";

  // Fail-closed CORS: only echo Access-Control-Allow-Origin when the request
  // origin matches the configured allowlist (or wildcard). Server-to-server
  // callers (Supabase DB webhook, no Origin header) are unaffected.
  let allowOrigin: string | null = null;
  if (ALLOWED_ORIGIN === "*") allowOrigin = "*";
  else if (ALLOWED_ORIGIN && origin === ALLOWED_ORIGIN) allowOrigin = origin;

  if (req.method === "OPTIONS") {
    const corsHeaders: Record<string, string> = {
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info, x-webhook-secret",
    };
    if (allowOrigin) corsHeaders["Access-Control-Allow-Origin"] = allowOrigin;
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // Silent CORS rejection for unexpected origins (and for any browser caller
  // when ALLOWED_ORIGIN is unset).
  if (ALLOWED_ORIGIN === "*") {
    // wildcard — allow everything
  } else if (ALLOWED_ORIGIN) {
    if (origin && origin !== ALLOWED_ORIGIN) {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
  } else if (origin) {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  // Webhook secret check — MANDATORY. Runs before parsing the body so
  // unauthenticated callers can't even trigger JSON parsing. If the secret is
  // not configured the function fails CLOSED (rejects everything) rather than
  // open. Configure the matching header "x-webhook-secret: <value>" in
  // Supabase Dashboard → Database → Webhooks.
  {
    const provided = req.headers.get("x-webhook-secret") ?? "";
    if (!WEBHOOK_SECRET || !safeEqual(provided, WEBHOOK_SECRET)) {
      // Silent 200 to avoid leaking whether the URL is a real webhook target.
      console.error("[on-session-created] rejected — missing or invalid webhook secret");
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return new Response("bad json", { status: 400 });
  }

  if (payload.type !== "INSERT") {
    return new Response(JSON.stringify({ skipped: true }), { status: 200 });
  }

  const record = payload.record as Record<string, unknown>;
  if (!record?.email) {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  // Silently ignore sessions with a malformed store_id — they were not created by our app.
  if (record.store_id && !isValidStoreId(record.store_id)) {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  // Everything the e-mail says about the product — and the discount in the code — comes from the
  // DATABASE, not from the row. The row is written by a public (anon-key) client: a forged
  // product_name / product_video / discount_percent would otherwise be e-mailed, from our
  // sender, to any address the caller likes. An unknown product gets no e-mail at all.
  let facts: ProductFacts | null;
  try {
    facts = await loadProductFacts(supabase, record);
  } catch (err) {
    console.error("[on-session-created] catalogue not readable — nothing sent. session:", record.id, String(err));
    return new Response(JSON.stringify({ ok: false, error: "catalogue unavailable" }), { status: 500 });
  }
  if (!facts) {
    console.warn("[on-session-created] unknown product — no e-mail sent. session:", record.id);
    return new Response(JSON.stringify({ ok: true, skipped: "unknown product" }), { status: 200 });
  }
  record.product_name  = facts.name;
  record.product_price = facts.price;
  record.product_image = facts.image;
  record.product_video = facts.video;
  const discountPct = facts.discountPct;

  // Customer PII (nome / cognome / email) is stored in plaintext because the
  // manager dashboard must search and display it; it is protected by row-level
  // security (no anon read; managers/consulenti scoped by store), Supabase's
  // at-rest storage encryption, and a retention purge. See ADR 003.

  // One lead, one e-mail, one code. The database decides, under a lock, whether THIS call may send: not if the
  // e-mail already went out, if another delivery of the same event is sending it now, if the address got one in the
  // last hour, or if the code would already have expired. It stores the code (or hands back the one the lead already
  // has) before anything is sent, so a customer never holds a code that staff cannot find.
  // Migration 20261224000001_one_email_per_lead.sql must be applied before this function is deployed.
  const emailNorm = String(record.email).trim().toLowerCase();
  const { data: reservation, error: reserveErr } = await supabase.rpc("begin_session_email", {
    p_session_id: record.id,
    p_code:       genDiscountCode(discountPct),
    p_discount:   discountPct,
    p_skip_limit: WHITELIST_EMAILS.has(emailNorm),
  });
  if (reserveErr || !reservation) {
    console.error("[on-session-created] could not reserve the e-mail — nothing sent. session:", record.id, reserveErr?.message);
    return new Response(JSON.stringify({ ok: false, error: "reservation failed" }), { status: 500 });
  }
  if (!reservation.send) {
    console.log("[on-session-created] not sent:", reservation.reason, "session:", record.id);
    return new Response(JSON.stringify({ ok: true, skipped: reservation.reason }), { status: 200 });
  }
  const code = String(reservation.code);

  // Fetch product-specific FAQ: check product_settings first, then custom_products as fallback.
  const faq: Array<{ q: string; a: string }> = [];
  if (record.matched_product_id) {
    // product_settings has one row PER STORE; without the store filter maybeSingle() fails as soon
    // as two stores configure the same product and the store's own FAQ would silently never be used.
    const { data: ps } = record.store_id
      ? await supabase
          .from("product_settings")
          .select("faq_q1,faq_a1,faq_q2,faq_a2,faq_q3,faq_a3")
          .eq("product_id", record.matched_product_id)
          .eq("store_id", String(record.store_id))
          .maybeSingle()
      : { data: null };
    if (ps) {
      for (const n of [1, 2, 3] as const) {
        const q = String((ps as Record<string, unknown>)[`faq_q${n}`] ?? "").trim();
        const a = String((ps as Record<string, unknown>)[`faq_a${n}`] ?? "").trim();
        if (q && a) faq.push({ q, a });
      }
    }
    // Fallback: custom products store FAQ as a JSONB array
    if (faq.length === 0) {
      const { data: cp } = await supabase
        .from("custom_products")
        .select("faq")
        .eq("id", String(record.matched_product_id))
        .maybeSingle();
      if (cp?.faq) {
        for (const item of (cp.faq as { q: string; a: string }[])) {
          if (item.q?.trim() && item.a?.trim())
            faq.push({ q: item.q.trim(), a: item.a.trim() });
        }
      }
    }
  }

  // Product image fallback — if the session snapshot carries no usable image
  // (an older kiosk build stored null for a root-relative asset, or the column
  // was never written), recover it from the catalog so the email still shows
  // the product. Per-store override first, then
  // the global custom_products row. safeUrl() (in email.ts) absolutises any
  // root-relative path against SITE_URL.
  if (!safeUrl(String(record.product_image ?? ""), SITE_URL) && record.matched_product_id) {
    let img = "";
    if (record.store_id) {
      const { data: psImg } = await supabase
        .from("product_settings")
        .select("image_url")
        .eq("product_id", record.matched_product_id)
        .eq("store_id", record.store_id)
        .maybeSingle();
      img = String(psImg?.image_url ?? "").trim();
    }
    if (!img) {
      const { data: cpImg } = await supabase
        .from("custom_products")
        .select("image_url")
        .eq("id", String(record.matched_product_id))
        .maybeSingle();
      img = String(cpImg?.image_url ?? "").trim();
    }
    if (img) record.product_image = img;
  }

  // Load the editable email template row for this session's language.
  // Each supported language has its own row in email_template (keyed by language column).
  // `*`: a column added later (`note`) must not turn the whole read into an error on a database that does not have it yet.
  const lang = emailLang(record.language);
  const { data: tplRow } = await supabase
    .from("email_template")
    .select("*")
    .eq("language", lang)
    .maybeSingle();
  // (the e-mail's copies; the lead and the sheet keep what was typed)
  const nome    = personName(record.nome);
  const cognome = personName(record.cognome);
  const pct     = Number(record.match_percent ?? 0);
  const tpl     = fillTemplate(tplRow, lang, nome, pct);
  const html    = buildEmail({
    lang, nome, cognome, email: String(record.email), pct, code, faq, tpl, siteUrl: SITE_URL,
    productName: facts.name, productPrice: facts.price, productImage: String(record.product_image ?? ""), productVideo: facts.video,
  });

  const brevoRes = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": BREVO_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender: { name: tpl.sender_name, email: EMAIL_SENDER },
      // Customers should not reply directly. Point Reply-To at a noreply mailbox
      // so the "Reply" button in email clients doesn't send anything to a real inbox.
      replyTo: { name: `${tpl.sender_name.slice(0, 58)} (no-reply)`, email: EMAIL_REPLY_TO },
      to: [{ email: record.email, name: [nome, cognome].filter(Boolean).join(" ").slice(0, 70).trim() || undefined }], // (Brevo: at most 70 characters)
      subject: tpl.subject,
      htmlContent: html,
    }),
  });

  if (!brevoRes.ok) {
    // It was refused, so nothing went out: give the reservation back and a new delivery may try at once. (When
    // nobody answers, fetch throws and the reservation stays: the e-mail may have left. It expires after 5 minutes.)
    await supabase.from("quiz_sessions").update({ email_reserved_at: null }).eq("id", record.id);
    // the provider's code only: its message may repeat the customer's address, which belongs neither in a log nor in the answer
    const refusal = await brevoRes.json().catch(() => ({})) as { code?: unknown };
    console.error("[on-session-created] Brevo refused:", brevoRes.status, String(refusal.code ?? "").slice(0, 60), "session:", record.id);
    return new Response(JSON.stringify({ ok: false }), { status: 500 });
  }

  // Mark email as sent only after Brevo confirms delivery.
  const markSent = () => supabase.from("quiz_sessions").update({ email_sent: true }).eq("id", record.id);
  const { error: markErr } = await markSent();
  if (markErr && (await markSent()).error) {
    console.error("[on-session-created] e-mail sent but not recorded. session:", record.id, markErr.message);
  }

  const brevoData = await brevoRes.json().catch(() => ({})) as { messageId?: string };
  // Log messageId only — never raw email (Supabase Edge logs are operational, not for PII).
  console.log("[on-session-created] email sent:", brevoData.messageId, "session:", record.id);

  // Server-side Google Sheets relay — fire-and-forget, never blocks email delivery.
  if (SHEETS_WEBHOOK) {
    const sheetsPayload = {
      data:     new Date().toLocaleString("it-IT", { timeZone: SHEETS_TIMEZONE }),
      nome:     sheetsSafe(record.nome),
      cognome:  sheetsSafe(record.cognome),
      email:    sheetsSafe(record.email),
      prodotto: sheetsSafe(record.product_name),
      match:    `${Number(record.match_percent ?? 0)}%`,
      store_id: sheetsSafe(record.store_id),
    };
    const relay = fetch(SHEETS_WEBHOOK, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(sheetsPayload),
    }).then((res) => { if (!res.ok) console.error("[on-session-created] sheets relay refused:", res.status, "session:", record.id); })
      .catch((err) => console.error("[on-session-created] sheets relay failed:", String(err), "session:", record.id));
    // the platform may stop the function as soon as it has answered: ask it to wait for the copy
    (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(relay);
  }

  return new Response(JSON.stringify({ ok: true, code, emailId: brevoData.messageId }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
