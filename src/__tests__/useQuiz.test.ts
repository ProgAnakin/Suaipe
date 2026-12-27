import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/useSound", () => ({ useSound: () => ({ play: () => {} }) }));
import { useQuiz } from "@/hooks/useQuiz";

describe("useQuiz: one answer per card, whoever holds an old card", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("a finger that lands on a card already leaving cannot answer again, nor skip the next question", () => {
    const done = vi.fn();
    const { result } = renderHook(() => useQuiz(done));
    for (let i = 0; i < 8; i++) {
      const leaving = result.current.handleSwipe; // the card on screen keeps the function it was drawn with
      act(() => { leaving("right"); });
      act(() => { vi.advanceTimersByTime(240); });
      act(() => { leaving("left"); vi.advanceTimersByTime(240); }); // the hurried finger lifts after the change of card
      expect(result.current.currentIndex).toBe(Math.min(i + 1, 7));
    }
    expect(done).toHaveBeenCalledTimes(1);
    expect(Object.values(done.mock.calls[0][0])).toEqual(Array(8).fill(true));
  });
});
