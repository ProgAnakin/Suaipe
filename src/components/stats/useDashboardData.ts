import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { endOfLocalDayISO, startOfLocalDayISO } from "@/lib/dayRange";
import { fetchAllPages } from "@/lib/fetchAllPages";
import { daysAgoStr, type FunnelCounts, type QuizSession } from "./types";

/** Safety cap on the sessions read for the charts (50 pages of 1000). */
const MAX_SESSIONS = 50_000;
const REFRESH_DEBOUNCE_MS = 3000;

interface DashboardDataOptions {
  dateFrom: string;
  dateTo: string;
  filterStore: string | null;
  dateRangeInvalid: boolean;
}

/**
 * Pulls quiz_sessions (server-side filtered by date + store, page by page — PostgREST answers at
 * most 1000 rows per request, which used to cut every chart at 1000 sessions) and the three
 * funnel event counts for THE SAME store and dates. The manual refresh is debounced so a frantic
 * click on Refresh doesn't hammer Supabase.
 */
export const useDashboardData = ({ dateFrom, dateTo, filterStore, dateRangeInvalid }: DashboardDataOptions) => {
  const [sessions, setSessions] = useState<QuizSession[]>([]);
  /** when each session of the last 7 local days was made: the chosen store, but NOT the chosen dates */
  const [weekTimes, setWeekTimes] = useState<string[]>([]);
  const [funnel, setFunnel] = useState<FunnelCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  /** more sessions exist than were read (MAX_SESSIONS): the charts cover the newest ones only */
  const [truncated, setTruncated] = useState(false);
  /** when the numbers on screen were read */
  const [readAt, setReadAt] = useState(0);
  const lastFetchRef = useRef<number>(0);
  const latest = useRef(0);

  const fetchData = useCallback(async (isManual = false) => {
    if (isManual && Date.now() - lastFetchRef.current < REFRESH_DEBOUNCE_MS) return;
    lastFetchRef.current = Date.now();
    setLoading(true);
    setHasError(false);

    // A slower, older answer must not replace the one for the store and dates now chosen — and what the last choice showed
    // must not stay behind (nor be exported under the new store's name) when the new one cannot be read.
    const mine = ++latest.current;
    const stale = () => mine !== latest.current;
    setSessions([]); setWeekTimes([]); setFunnel(null); setTruncated(false);

    if (dateRangeInvalid) { setLoading(false); return; }

    const week = fetchAllPages<{ id: string; created_at: string }>((from, to) => {
      let q = supabase.from("quiz_sessions").select("id, created_at")
        .gte("created_at", startOfLocalDayISO(daysAgoStr(6)))
        .order("created_at", { ascending: false }).order("id").range(from, to);
      if (filterStore) q = q.eq("store_id", filterStore);
      return q;
    }, { maxRows: MAX_SESSIONS, key: (r) => r.id });

    const { rows, truncated: cut, error } = await fetchAllPages<QuizSession>((from, to) => {
      let q = supabase
        .from("quiz_sessions")
        .select("id, email, nome, cognome, matched_product_id, product_name, match_percent, created_at, store_id, email_sent, discount_code, code_redeemed")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to);
      if (dateFrom) q = q.gte("created_at", startOfLocalDayISO(dateFrom));
      if (dateTo)   q = q.lte("created_at", endOfLocalDayISO(dateTo));
      if (filterStore) q = q.eq("store_id", filterStore);
      return q;
    }, { maxRows: MAX_SESSIONS, key: (r) => r.id });
    if (stale()) return;
    if (error) setHasError(true);
    else { setSessions(rows); setTruncated(cut); }
    const { rows: weekRows, error: weekError } = await week;
    if (stale()) return;
    if (weekError) setHasError(true);
    else setWeekTimes(weekRows.map((r) => r.created_at));

    // The funnel follows the same store and dates as everything else on the page — a store's
    // claim rate computed from every store's events says nothing about that store. Wrapped so a
    // network rejection here can't abort the dashboard and leave it stuck on the loading spinner.
    try {
      const count = (type: "quiz_started" | "result_shown" | "claimed") => {
        let q = supabase.from("quiz_funnel_events").select("*", { count: "exact", head: true }).eq("event_type", type);
        if (dateFrom) q = q.gte("created_at", startOfLocalDayISO(dateFrom));
        if (dateTo)   q = q.lte("created_at", endOfLocalDayISO(dateTo));
        if (filterStore) q = q.eq("store_id", filterStore);
        return q;
      };
      const [startedRes, resultRes, claimedRes] = await Promise.all([count("quiz_started"), count("result_shown"), count("claimed")]);
      if (stale()) return;
      const failed = startedRes.error ?? resultRes.error ?? claimedRes.error;
      if (failed) throw failed; // "could not read" must not be drawn as zero visitors
      setFunnel({
        started:     startedRes.count ?? 0,
        resultShown: resultRes.count  ?? 0,
        claimed:     claimedRes.count ?? 0,
      });
    } catch (err) {
      console.error("[suaipe] funnel counts fetch failed:", err);
      if (!stale()) setHasError(true);
    }
    if (stale()) return;

    setReadAt(Date.now());
    setLoading(false);
  }, [dateFrom, dateTo, filterStore, dateRangeInvalid]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return { sessions, weekTimes, funnel, loading, hasError, truncated, readAt, refetch: fetchData };
};
