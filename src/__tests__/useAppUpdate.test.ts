import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useAppUpdate } from "@/hooks/useAppUpdate";

const reload = vi.fn();
const update = vi.fn(async () => undefined);
let worker: EventTarget & { controller: object | null; getRegistration: () => Promise<{ update: typeof update }> };

function install(controller: object | null) {
  worker = Object.assign(new EventTarget(), { controller, getRegistration: async () => ({ update }) });
  Object.defineProperty(navigator, "serviceWorker", { value: worker, configurable: true });
}
const newVersion = () => worker.dispatchEvent(new Event("controllerchange"));

describe("useAppUpdate", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    reload.mockClear(); update.mockClear();
    vi.stubGlobal("location", { reload });
  });
  afterEach(() => {
    vi.useRealTimers(); vi.unstubAllGlobals();
    delete (navigator as unknown as Record<string, unknown>).serviceWorker;
  });

  it("loads the new version once the attract screen has been quiet for a while", () => {
    install({}); renderHook(() => useAppUpdate(true));
    newVersion();
    vi.advanceTimersByTime(25_000); expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000); expect(reload).toHaveBeenCalled();
  });

  it("waits while somebody touches the screen, and during a whole visit", () => {
    install({}); const { rerender } = renderHook(({ attract }) => useAppUpdate(attract), { initialProps: { attract: true } });
    newVersion();
    vi.advanceTimersByTime(20_000); window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(20_000); expect(reload).not.toHaveBeenCalled();
    rerender({ attract: false });
    vi.advanceTimersByTime(30 * 60_000); expect(reload).not.toHaveBeenCalled(); expect(update).not.toHaveBeenCalled();
    rerender({ attract: true });
    vi.advanceTimersByTime(35_000); expect(reload).toHaveBeenCalled();
  });

  it("the first worker of a new iPad is not a new version", () => {
    install(null); renderHook(() => useAppUpdate(true));
    newVersion(); vi.advanceTimersByTime(120_000); expect(reload).not.toHaveBeenCalled();
    newVersion(); vi.advanceTimersByTime(5_000); expect(reload).toHaveBeenCalled();
  });

  it("asks the host for a new version every quarter of an hour", async () => {
    install({}); renderHook(() => useAppUpdate(true));
    await vi.advanceTimersByTimeAsync(15 * 60_000); expect(update).toHaveBeenCalledTimes(1);
  });

  it("…in a busy shop too, where no attract screen stands that long", async () => {
    install({}); const { rerender } = renderHook(({ attract }) => useAppUpdate(attract), { initialProps: { attract: true } });
    for (let visit = 0; visit < 6; visit++) { // an hour, a customer every ten minutes
      await vi.advanceTimersByTimeAsync(8 * 60_000); rerender({ attract: false });
      await vi.advanceTimersByTimeAsync(2 * 60_000); rerender({ attract: true });
    }
    expect(update.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it("a browser without service workers is left alone", () => {
    expect(() => renderHook(() => useAppUpdate(true))).not.toThrow();
  });
});
