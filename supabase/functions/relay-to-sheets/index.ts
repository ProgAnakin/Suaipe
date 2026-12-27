// Supabase Edge Function — server-side relay to Google Sheets Apps Script webhook.
// Keeps the webhook URL out of the client bundle (never exposed to the browser).
//
// For a manual relay by a manager or a store responsible (on-session-created writes to the sheet by itself and never calls
// this function; nothing in the app calls it today).
//
// Required secret (set via Supabase Dashboard → Edge Functions → Secrets):
//   GOOGLE_SHEETS_WEBHOOK_URL — the Apps Script doPost URL
//
// Optional secret:
//   ALLOWED_ORIGIN — restrict CORS to a specific domain

import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const WEBHOOK_URL    = Deno.env.get("GOOGLE_SHEETS_WEBHOOK_URL") ?? "";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") ?? ""; // unset = no browser, as in the other two functions
const SUPABASE_URL   = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY    = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const SILENT_OK   = JSON.stringify({ ok: true });
// Payload is a fixed 7-field projection truncated to 500 chars each — a
// well-behaved client tops out well below 10 KB. Reject anything bigger early
// to avoid wasting function memory on malicious large bodies.
const MAX_BODY_SIZE = 16 * 1024;

serve(async (req) => {
  const CORS: Record<string, string> = {
    ...(ALLOWED_ORIGIN && { "Access-Control-Allow-Origin": ALLOWED_ORIGIN }),
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
  };

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return new Response(SILENT_OK, { status: 200, headers: CORS });

  if (ALLOWED_ORIGIN !== "*") {
    const origin = req.headers.get("origin") ?? "";
    if (origin && origin !== ALLOWED_ORIGIN) {
      return new Response(SILENT_OK, { headers: { ...CORS, "Content-Type": "application/json" } });
    }
  }

  // Require a valid Supabase JWT — prevents unauthenticated external callers.
  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return new Response(SILENT_OK, { headers: { ...CORS, "Content-Type": "application/json" } });
  }
  // Fail closed: if we can't verify the caller because the auth env is unset,
  // refuse rather than skip validation and relay anyway. (Prod always has these
  // set.)
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return new Response(SILENT_OK, { headers: { ...CORS, "Content-Type": "application/json" } });
  }
  {
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data, error } = await admin.auth.getUser(token);
    // …and a role that sees leads: a consulente, or an account nobody gave a role to, does not write in the CRM
    const { data: role } = error || !data.user ? { data: null }
      : await admin.from("store_roles").select("role").eq("user_id", data.user.id).in("role", ["manager", "consulente_responsabile"]).limit(1).maybeSingle();
    if (!role) {
      return new Response(SILENT_OK, { headers: { ...CORS, "Content-Type": "application/json" } });
    }
  }

  if (!WEBHOOK_URL) {
    return new Response(JSON.stringify({ ok: true, skipped: true }), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }

  // Reject oversized bodies: by what they declare, and — a chunked request declares nothing — by what they turn out to be.
  let text = "";
  if (Number(req.headers.get("content-length") ?? 0) <= MAX_BODY_SIZE && req.body) {
    const reader = req.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      text += part.value;
      if (text.length > MAX_BODY_SIZE) break;
    }
    await reader.cancel().catch(() => {});
  } else text = " ".repeat(MAX_BODY_SIZE + 1);
  if (text.length > MAX_BODY_SIZE) {
    return new Response("Payload too large", { status: 413, headers: CORS });
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response("Bad Request", { status: 400, headers: CORS });
  }

  const allowed = ["data", "nome", "cognome", "email", "prodotto", "match", "store_id"] as const;
  const safe: Record<string, string> = {};
  if (body && typeof body === "object") {
    for (const key of allowed) {
      const val = (body as Record<string, unknown>)[key];
      // a cell that starts with = + - @ would run as a formula in the sheet: keep it text
      if (typeof val === "string") {
        const text = val.replace(/[\r\n]+/g, " ").trim().slice(0, 500);
        safe[key] = /^[=+\-@]/.test(text) ? `'${text}` : text;
      }
    }
  }

  try {
    const res = await fetch(WEBHOOK_URL, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(safe),
    });
    if (!res.ok) console.error("[relay-to-sheets] refused:", res.status);
  } catch (err) {
    console.error("[relay-to-sheets] failed:", String(err)); // not critical: Supabase is the source of truth
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { ...CORS, "Content-Type": "application/json" },
  });
});
