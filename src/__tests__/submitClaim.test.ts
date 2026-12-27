import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NETWORK_TIMEOUT_MS } from "@/config/timings";

const answer = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ insert: () => ({ abortSignal: (s: AbortSignal) => answer(s) }) }) },
}));
import { submitClaim, type ClaimPayload } from "@/lib/submitClaim";

const payload = { id: "1", email: "a@example.com" } as ClaimPayload;
const fails = (status: number, code = "") => ({ error: { code, message: "x" }, status });

beforeEach(() => { vi.useFakeTimers(); answer.mockReset(); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
const run = async () => { const p = submitClaim(payload); await vi.runAllTimersAsync(); return p; };

describe("submitClaim", () => {
  it("retries a hiccup and reports the lead as stored", async () => {
    answer.mockResolvedValueOnce(fails(503)).mockResolvedValueOnce({ error: null, status: 201 });
    expect(await run()).toBe("stored");
  });

  it("a duplicate id means an earlier attempt got through", async () => {
    answer.mockResolvedValue(fails(409, "23505"));
    expect(await run()).toBe("stored");
    expect(answer).toHaveBeenCalledTimes(1);
  });

  // 540 is what a paused Supabase project answers, 402 one over its quota; 0 is a fetch that never left
  it.each([0, 402, 404, 408, 429, 500, 503, 540])("status %i, three times: nobody is there — keep the lead", async (status) => {
    answer.mockResolvedValue(fails(status));
    expect(await run()).toBe("unreachable");
    expect(answer).toHaveBeenCalledTimes(3);
  });

  it.each([[403, "42501"], [400, "P0001"], [401, "PGRST301"]])("status %i (%s): the database said no", async (status, code) => {
    answer.mockResolvedValue(fails(status, code));
    expect(await run()).toBe("refused");
  });

  it("a hanging network costs the customer one timeout, not three", async () => {
    answer.mockImplementation((s: AbortSignal) => new Promise((resolve) => s.addEventListener("abort", () => resolve(fails(0)))));
    const started = Date.now();
    expect(await run()).toBe("unreachable");
    expect(answer).toHaveBeenCalledTimes(1);
    expect(Date.now() - started).toBeLessThan(NETWORK_TIMEOUT_MS + 1_000);
  });

  it("does not even try when the device knows it is offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(await run()).toBe("unreachable");
    expect(answer).not.toHaveBeenCalled();
  });
});
