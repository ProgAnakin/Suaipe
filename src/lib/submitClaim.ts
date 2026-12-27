import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { NETWORK_TIMEOUT_MS } from "@/config/timings";

export type ClaimPayload = Database["public"]["Tables"]["quiz_sessions"]["Insert"] & { id: string };

/**
 * stored       the database has the lead
 * unreachable  nobody answered, or the answer was "not now" (offline, timeout, 5xx, a paused backend): try later
 * refused      the database understood the lead and said no: sending the same thing again now will not help
 */
export type ClaimOutcome = "stored" | "unreachable" | "refused";

type InsertResult = { error: { code?: string; message: string } | null; status?: number };

/** One attempt to store the lead. A request that never answers is abandoned after NETWORK_TIMEOUT_MS. */
export async function insertClaim(payload: ClaimPayload): Promise<ClaimOutcome> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), NETWORK_TIMEOUT_MS);
  let result: InsertResult;
  try {
    result = await supabase.from("quiz_sessions").insert(payload).abortSignal(abort.signal);
  } catch (err) {
    result = { error: { message: err instanceof Error ? err.message : String(err) }, status: 0 };
  } finally {
    clearTimeout(timer);
  }
  const { error, status = 0 } = result;
  // 23505 = unique violation on the id: an earlier attempt of THIS claim did get through.
  if (!error || error.code === "23505") return "stored";
  console.error("[suaipe] quiz_sessions insert failed:", error);
  // 402 = the project is over its plan's quota, 404 = the API lost sight of the table: neither says anything about this lead
  return [0, 402, 404, 408, 429].includes(status) || status >= 500 ? "unreachable" : "refused";
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Up to three attempts with a short backoff, while a customer is watching a spinner. A network that lets requests
 * hang is given ONE full timeout, not three: the caller has somewhere to keep the lead (claimOutbox.ts), so the
 * customer does not have to stand there for 36 seconds.
 */
export async function submitClaim(payload: ClaimPayload): Promise<ClaimOutcome> {
  if (!navigator.onLine) return "unreachable";
  const startedAt = Date.now();
  let outcome: ClaimOutcome = "unreachable";
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await wait(500 * 2 ** (attempt - 1));
    outcome = await insertClaim(payload);
    if (outcome === "stored" || Date.now() - startedAt >= NETWORK_TIMEOUT_MS) break;
  }
  return outcome;
}
