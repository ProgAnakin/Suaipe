import { useSearchParams } from "react-router-dom";

/**
 * URL-persisted filters for the analytics dashboard (date range + store).
 * Persisting in the query string means a manager can bookmark or share a
 * filtered view, and a refresh doesn't lose state. `dateRangeInvalid` is
 * computed here so every consumer sees the same boolean.
 */
export const useDashboardFilters = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const dateFrom = searchParams.get("from") ?? "";
  const dateTo = searchParams.get("to") ?? "";
  const filterStore = searchParams.get("store") ?? null;

  // One call per click, with everything that changes in it: react-router does not queue two updates made in the same
  // event (the second starts from the same URL and erases the first), which is how "7 days" used to set only its end.
  const update = (changes: Partial<Record<"from" | "to" | "store", string | null>>) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true });
  };

  const setDates      = (from: string, to: string) => update({ from, to });
  const setFilterStore = (v: string | null) => update({ store: v });
  const clearAll       = () => update({ from: null, to: null, store: null });

  const isFiltered = dateFrom !== "" || dateTo !== "" || filterStore !== null;
  const dateRangeInvalid = !!(dateFrom && dateTo && dateTo < dateFrom);

  return {
    dateFrom, dateTo, filterStore,
    setDates, setFilterStore,
    clearAll,
    isFiltered, dateRangeInvalid,
  };
};
