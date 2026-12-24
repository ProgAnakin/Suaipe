import { supabase } from "@/integrations/supabase/client";
import { NETWORK_TIMEOUT_MS } from "@/config/timings";

export type FunnelEvent = "quiz_started" | "result_shown" | "claimed";

const RETRY_AFTER_MS = [1_000, 4_000];

/**
 * One step of a visit, for the funnel in /stats and "Not claimed" in /manager. Never blocks the customer and never
 * throws. A hiccup is retried: a `claimed` that got lost made a customer who took the offer count as one who walked away.
 * Safe to repeat: the database keeps one row per (visit, step) and answers 23505 to a second one.
 */
export async function trackFunnel(funnelKey: string, step: FunnelEvent, storeId: string | null): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), NETWORK_TIMEOUT_MS);
    let failure: { code?: string; message: string } | null;
    let status = 0;
    try {
      ({ error: failure, status } = await supabase.from("quiz_funnel_events")
        .insert({ funnel_key: funnelKey, event_type: step, store_id: storeId })
        .abortSignal(abort.signal));
    } catch (err) {
      failure = { message: err instanceof Error ? err.message : String(err) };
    } finally {
      clearTimeout(timer);
    }
    if (!failure || failure.code === "23505") return;
    const refused = status >= 400 && status < 500 && status !== 408 && status !== 429;
    if (refused || attempt >= RETRY_AFTER_MS.length) {
      console.error("[suaipe] funnel event failed:", step, failure);
      return;
    }
    await new Promise((r) => setTimeout(r, RETRY_AFTER_MS[attempt]));
  }
}

/** A lead that waited on the device has arrived: record every step of its visit — the earlier ones may have been lost too. */
export async function trackDeliveredVisit(funnelKey: string, storeId: string | null): Promise<void> {
  for (const step of ["quiz_started", "result_shown", "claimed"] as const) await trackFunnel(funnelKey, step, storeId);
}
