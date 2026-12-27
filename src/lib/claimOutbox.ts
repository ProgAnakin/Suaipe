import { OFFLINE_KEEP_MS } from "@/config/timings";
import { clearCache } from "@/lib/startupCache";
import type { ClaimOutcome, ClaimPayload } from "@/lib/submitClaim";

/**
 * Leads that could not be delivered yet.
 *
 * A shop's wifi drops, a backend is paused: the customer has answered the quiz, given an address and a consent,
 * and is about to walk away. The lead waits here — on this device only — and goes out by itself when the network is
 * back. Delivery is safe to repeat: every lead carries its own id and the database refuses a second copy.
 *
 * It is a stranger's name and address on a shared iPad, so: an entry is deleted the moment it is delivered, none
 * outlives OFFLINE_KEEP_MS, and nothing in the kiosk ever displays one (staff see a count).
 */
const KEY = "wb_claim_outbox";
/** Far beyond a day of visitors on one iPad; bounds the storage a broken backend can fill. */
export const MAX_QUEUED_CLAIMS = 500;

/** `funnelKey`: the visit it belongs to, so that its funnel can be completed on delivery (absent in entries of older builds). */
interface QueuedClaim { payload: ClaimPayload; queuedAt: number; funnelKey?: string }

function isQueuedClaim(x: unknown): x is QueuedClaim {
  const q = x as Partial<QueuedClaim> | null;
  return !!q && typeof q.queuedAt === "number" && !!q.payload
    && typeof q.payload.id === "string" && typeof q.payload.email === "string";
}

/** What is waiting, oldest first; device storage is never trusted to have the right shape. */
function read(): QueuedClaim[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter(isQueuedClaim) : [];
  } catch {
    return [];
  }
}

function write(queue: QueuedClaim[]): boolean {
  try {
    if (queue.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(queue));
    return true;
  } catch {
    return false; // storage full or blocked
  }
}

/** Forget what has waited too long. Returns how many leads are still waiting. */
export function pruneOutbox(now = Date.now()): number {
  const all = read();
  // a clock that jumped backwards must not make an entry immortal, nor throw a fresh one away
  const kept = all.filter((q) => Math.abs(now - q.queuedAt) < OFFLINE_KEEP_MS);
  if (kept.length !== all.length) {
    console.error(`[suaipe] ${all.length - kept.length} undelivered lead(s) expired on this device`);
    write(kept);
  }
  return kept.length;
}

/** Keep a lead for later. False when it could not be kept — the customer must then be told the truth. */
export function enqueueClaim(payload: ClaimPayload, funnelKey?: string, now = Date.now()): boolean {
  pruneOutbox(now);
  const queue = read().filter((q) => q.payload.id !== payload.id);
  if (queue.length >= MAX_QUEUED_CLAIMS) return false;
  const waiting = [...queue, { payload, queuedAt: now, funnelKey }];
  if (write(waiting)) return true;
  // storage full: the cached catalogue can be read again, a customer cannot
  clearCache(`startup_${payload.store_id}`);
  return write(waiting);
}

let flushing: Promise<number> | null = null;

/**
 * Deliver what is waiting, oldest first, one at a time. Stops at the first sign that the backend is still away; steps
 * over a lead the database refuses (a rate limit, say), which is tried again next time until it expires.
 * `onDelivered` hears of each lead that arrived and of the visit it came from.
 * Resolves to the number of leads still waiting. Calls that overlap share one run.
 */
export function flushOutbox(
  send: (payload: ClaimPayload) => Promise<ClaimOutcome>,
  onDelivered?: (payload: ClaimPayload, funnelKey: string | undefined) => void,
): Promise<number> {
  flushing ??= (async () => {
    try {
      pruneOutbox();
      for (const { payload, funnelKey } of read()) {
        const outcome = await send(payload);
        // re-read: another customer may have been queued while this one was on its way
        if (outcome === "stored") {
          write(read().filter((q) => q.payload.id !== payload.id));
          onDelivered?.(payload, funnelKey);
        } else if (outcome === "unreachable") break;
      }
      return read().length;
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}
