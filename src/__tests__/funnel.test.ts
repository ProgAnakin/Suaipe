import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ insert: (row: unknown) => ({ abortSignal: () => insert(row) }) }) },
}));
import { trackDeliveredVisit, trackFunnel } from "@/lib/funnel";

const ok = { error: null, status: 201 };
const fails = (status: number, code = "") => ({ error: { code, message: "x" }, status });

beforeEach(() => { vi.useFakeTimers(); insert.mockReset(); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("trackFunnel", () => {
  const run = async () => { const p = trackFunnel("visit", "claimed", "milano"); await vi.runAllTimersAsync(); return p; };

  it("retries a hiccup, whether the server answers 5xx or the request never leaves", async () => {
    insert.mockResolvedValueOnce(fails(503)).mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(ok);
    await run();
    expect(insert).toHaveBeenCalledTimes(3);
    expect(insert).toHaveBeenLastCalledWith({ funnel_key: "visit", event_type: "claimed", store_id: "milano" });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("takes 'already there' for a success and does not insist on a refusal", async () => {
    insert.mockResolvedValue(fails(409, "23505"));
    await run();
    expect(insert).toHaveBeenCalledTimes(1);
    expect(console.error).not.toHaveBeenCalled();
    insert.mockReset().mockResolvedValue(fails(400, "23514"));
    await run();
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("gives up after three attempts without throwing", async () => {
    insert.mockResolvedValue(fails(500));
    await expect(run()).resolves.toBeUndefined();
    expect(insert).toHaveBeenCalledTimes(3);
  });

  it("completes the whole visit of a lead that was delivered late", async () => {
    insert.mockResolvedValue(ok);
    await trackDeliveredVisit("visit", "lisboa");
    expect(insert.mock.calls.map(([r]) => r.event_type)).toEqual(["quiz_started", "result_shown", "claimed"]);
  });
});
