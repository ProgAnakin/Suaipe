import { daysAgoStr, startOfMonthStr, todayStr } from "./types";
import type { StatsFilters } from "./useDashboardFilters";

/** The days in words: what the menu offers, and the title of whatever is chosen. */
export const PERIODS = [
  { id: "today", word: "Today", from: todayStr },
  { id: "7", word: "Last 7 days", from: () => daysAgoStr(6) },
  { id: "30", word: "Last 30 days", from: () => daysAgoStr(29) },
  { id: "month", word: "This month", from: startOfMonthStr },
];

export const day = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number), date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y !== new Date().getFullYear() && { year: "numeric" }) });
};

export function periodWord({ dateFrom, dateTo, allTime, period }: StatsFilters): string {
  if (allTime) return "All time";
  const same = PERIODS.filter((p) => dateFrom === p.from() && dateTo === todayStr());
  if (same.length) return (same.find((p) => p.id === period) ?? same[0]).word;
  if (dateFrom && dateTo) return dateFrom === dateTo ? day(dateFrom) : `${day(dateFrom)} – ${day(dateTo)}`;
  return dateFrom ? `Since ${day(dateFrom)}` : `Until ${day(dateTo)}`;
}
