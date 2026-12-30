import { useSearchParams } from "react-router-dom";
import { daysAgoStr, todayStr } from "./types";

/**
 * URL-persisted filters of /stats (date range + store): a filtered view can be bookmarked or shared, and a refresh keeps it.
 * An address that names no dates shows the last 7 days; `?period=all` is everything ever stored. `lockedStore`: a store responsible sees
 * their own store whatever the address says (the database answers nothing else anyway).
 */
export const useDashboardFilters = (lockedStore: string | null) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const from = searchParams.get("from") ?? "", to = searchParams.get("to") ?? "";
  const period = searchParams.get("period");
  const allTime = !from && !to && period === "all";
  const recent = !from && !to && !allTime;
  const dateFrom = recent ? daysAgoStr(6) : from;
  const dateTo = recent ? todayStr() : to;
  const filterStore = lockedStore ?? searchParams.get("store");

  // One call per click, with everything that changes in it: react-router does not queue two updates made in the same
  // event (the second starts from the same URL and erases the first), which is how "7 days" used to set only its end.
  const update = (changes: Partial<Record<"from" | "to" | "store" | "period", string | null>>) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true });
  };

  return {
    dateFrom, dateTo, filterStore, allTime, period,
    /** `name`: which choice of the menu it was — on the 30th "This month" and "Last 30 days" are the same dates */
    setDates: (a: string, b: string, name: string | null = null) => update({ from: a, to: b, period: name }),
    showAll: () => update({ from: null, to: null, period: "all" }),
    setFilterStore: (v: string | null) => update({ store: v }),
    dateRangeInvalid: !!(dateFrom && dateTo && dateTo < dateFrom),
  };
};
export type StatsFilters = ReturnType<typeof useDashboardFilters>;
