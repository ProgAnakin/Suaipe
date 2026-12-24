import { useEffect } from "react";
import { OUTBOX_RETRY_INTERVAL_MS } from "@/config/timings";
import { flushOutbox, pruneOutbox } from "@/lib/claimOutbox";
import { trackDeliveredVisit } from "@/lib/funnel";
import { insertClaim } from "@/lib/submitClaim";

/** Deliver the waiting leads now, if there are any. Fire-and-forget. */
export function deliverWaitingClaims(): void {
  if (pruneOutbox() === 0 || !navigator.onLine) return;
  void flushOutbox(insertClaim, (payload, funnelKey) => {
    // the store of the LEAD: the iPad may have moved to another one meanwhile
    if (funnelKey) void trackDeliveredVisit(funnelKey, payload.store_id ?? null);
  });
}

/** Keeps trying while the kiosk page is open: at start-up, when the network comes back, and once a minute. */
export function useClaimOutbox(isOnline: boolean): void {
  useEffect(() => {
    deliverWaitingClaims();
    const timer = setInterval(deliverWaitingClaims, OUTBOX_RETRY_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isOnline]);
}
