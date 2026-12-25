import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useBgMusic } from "@/hooks/useBgMusic";

// jsdom has no Web Audio: a context that records what happens to it.
class FakeContext {
  static all: FakeContext[] = [];
  state = "suspended";
  currentTime = 0;
  destination = {};
  gain = { value: 0.5, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() };
  resume = vi.fn(() => Promise.reject(new Error("AudioContext is closed.")));
  close = vi.fn(() => Promise.resolve());
  constructor() { FakeContext.all.push(this); }
  createGain() { return { gain: this.gain, connect: vi.fn() }; }
}

beforeEach(() => { vi.useFakeTimers(); FakeContext.all = []; vi.stubGlobal("AudioContext", FakeContext); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("useBgMusic", () => {
  it("fades out when its screen is left, and only then releases the audio device", () => {
    const { rerender } = renderHook(({ on }) => useBgMusic(on, "attract"), { initialProps: { on: true } });
    const [ctx] = FakeContext.all;
    rerender({ on: false });
    expect(ctx.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, expect.any(Number));
    expect(ctx.close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_500);
    expect(ctx.close).toHaveBeenCalledTimes(1);
  });

  it("opens one context per screen and leaks none", () => {
    const { rerender, unmount } = renderHook(({ on }) => useBgMusic(on, "quiz"), { initialProps: { on: false } });
    const open = () => FakeContext.all.filter((c) => c.close.mock.calls.length === 0).length;
    for (let i = 0; i < 5; i++) {
      rerender({ on: true });
      expect(open()).toBeLessThanOrEqual(2); // someone hurrying through: the current track and one fading out
      rerender({ on: false });
    }
    rerender({ on: true });
    unmount();
    vi.advanceTimersByTime(2_000);
    expect(FakeContext.all).toHaveLength(6);
    expect(FakeContext.all.every((c) => c.close.mock.calls.length === 1)).toBe(true);
  });
});
