import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDashboardMetrics } from "@/components/stats/useDashboardMetrics";

// "Last 7 days" and "Today" promise the viewer's real days whatever dates are filtered.
const local = (day: number, hour: number) => new Date(2026, 9, day, hour).toISOString();

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 9, 10, 23, 30)); });
afterEach(() => { vi.useRealTimers(); });

describe("last 7 days", () => {
  it("counts by the viewer's day, first and last hour included, and ignores the filtered sessions", () => {
    const { result } = renderHook(() => useDashboardMetrics([], [local(10, 0), local(10, 23), local(9, 22), local(4, 0)]));
    expect(result.current.dayCounts.map((d) => [d.date, d.count])).toEqual([
      ["2026-10-04", 1], ["2026-10-05", 0], ["2026-10-06", 0], ["2026-10-07", 0], ["2026-10-08", 0], ["2026-10-09", 1], ["2026-10-10", 2],
    ]);
    expect(result.current.todaySessions).toBe(2);
    expect(result.current.total).toBe(0);
  });
});
