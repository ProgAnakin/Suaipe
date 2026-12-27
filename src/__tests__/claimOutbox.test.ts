import { beforeEach, describe, expect, it, vi } from "vitest";
import { enqueueClaim, flushOutbox, MAX_QUEUED_CLAIMS, pruneOutbox } from "@/lib/claimOutbox";
import { OFFLINE_KEEP_MS } from "@/config/timings";
import type { ClaimPayload } from "@/lib/submitClaim";

// Leads that could not be delivered wait on the iPad: none may be lost, sent twice, or kept longer than promised.

const KEY = "wb_claim_outbox";
const lead = (id: string) => ({ id, email: `${id}@example.com`, matched_product_id: "p1", match_percent: 80 }) as ClaimPayload;

beforeEach(() => { localStorage.clear(); vi.spyOn(console, "error").mockImplementation(() => {}); });

describe("claimOutbox", () => {
  it("delivers in the order the leads arrived and leaves nothing on the device", async () => {
    ["a", "b", "c"].forEach((id) => enqueueClaim(lead(id)));
    const sent: string[] = [];
    expect(await flushOutbox(async (p) => { sent.push(p.id); return "stored"; })).toBe(0);
    expect(sent).toEqual(["a", "b", "c"]);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("tells which visit each delivered lead came from, and nothing about the ones that stay", async () => {
    enqueueClaim(lead("a"), "visit-a");
    enqueueClaim(lead("b"), "visit-b");
    enqueueClaim(lead("c")); // queued by an older build
    const delivered = vi.fn();
    await flushOutbox(async (p) => (p.id === "b" ? "refused" : "stored"), delivered);
    expect(delivered.mock.calls.map(([p, visit]) => [p.id, visit])).toEqual([["a", "visit-a"], ["c", undefined]]);
  });

  it("stops at the first unreachable answer and keeps everything", async () => {
    ["a", "b"].forEach((id) => enqueueClaim(lead(id)));
    const send = vi.fn(async () => "unreachable" as const);
    expect(await flushOutbox(send)).toBe(2);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("a refused lead does not block the ones behind it, and stays for another try", async () => {
    ["a", "b"].forEach((id) => enqueueClaim(lead(id)));
    expect(await flushOutbox(async (p) => (p.id === "a" ? "refused" : "stored"))).toBe(1);
    expect(localStorage.getItem(KEY)).toContain("a@example.com");
    expect(localStorage.getItem(KEY)).not.toContain("b@example.com");
  });

  it("a lead queued while another is being delivered is not lost", async () => {
    enqueueClaim(lead("a"));
    expect(await flushOutbox(async () => { enqueueClaim(lead("b")); return "stored"; })).toBe(1);
    expect(localStorage.getItem(KEY)).toContain("b@example.com");
  });

  it("overlapping calls share one delivery run", async () => {
    enqueueClaim(lead("a"));
    const send = vi.fn(async () => "stored" as const);
    await Promise.all([flushOutbox(send), flushOutbox(send)]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("the same claim is kept once", () => {
    enqueueClaim(lead("a"));
    enqueueClaim(lead("a"));
    expect(pruneOutbox()).toBe(1);
  });

  it("forgets a lead after the promised time — also when the clock went backwards", () => {
    const now = Date.now();
    enqueueClaim(lead("a"), undefined, now);
    expect(pruneOutbox(now + OFFLINE_KEEP_MS - 1)).toBe(1);
    expect(pruneOutbox(now + OFFLINE_KEEP_MS)).toBe(0);
    enqueueClaim(lead("b"), undefined, now);
    expect(pruneOutbox(now - OFFLINE_KEEP_MS)).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("says no when it cannot keep the lead: storage blocked, or full", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("quota", "QuotaExceededError"); });
    expect(enqueueClaim(lead("a"))).toBe(false);
    setItem.mockRestore();
    localStorage.setItem(KEY, JSON.stringify(Array.from({ length: MAX_QUEUED_CLAIMS }, (_, i) => ({ payload: lead(`x${i}`), queuedAt: Date.now() }))));
    expect(enqueueClaim(lead("a"))).toBe(false);
  });

  it("a full iPad gives up the cached catalogue, which can be read again, before a customer", () => {
    localStorage.setItem("wm_cache_startup_milano", "{}");
    const real = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (localStorage.getItem("wm_cache_startup_milano") !== null) throw new DOMException("quota", "QuotaExceededError");
      real.call(this, k, v);
    });
    expect(enqueueClaim({ ...lead("a"), store_id: "milano" })).toBe(true);
    setItem.mockRestore();
    expect(localStorage.getItem(KEY)).toContain("a@example.com");
  });

  it.each(["not json", "null", "{}", '[null, 3, {"payload":{}}]'])("ignores corrupted storage: %s", async (raw) => {
    localStorage.setItem(KEY, raw);
    expect(pruneOutbox()).toBe(0);
    expect(enqueueClaim(lead("a"))).toBe(true);
    expect(await flushOutbox(async () => "stored")).toBe(0);
  });
});
