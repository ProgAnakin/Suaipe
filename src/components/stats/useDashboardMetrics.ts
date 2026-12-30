import { useMemo } from "react";
import { DAY_LABELS, daysAgoStr, productName, ymdLocal, type DayCount, type ProductStat, type QuizSession, type StoreStat } from "./types";

interface MatchBracket {
  label: string;
  min: number;
  max: number;
  count: number;
}

/**
 * Derives every chart / KPI value the dashboard renders from the raw
 * sessions list. All branches are memoised so an unrelated render
 * (e.g. opening a menu) doesn't recompute the lot.
 */
export const useDashboardMetrics = (filteredSessions: QuizSession[], weekTimes: string[]) => {
  // "Today" and the 7-day chart follow the chosen store but not the chosen dates, and count the VIEWER's days: a claim made
  // at 22:00 in Rio belongs to that evening, not to the UTC day after.
  const week = useMemo(() => {
    const perDay: Record<string, number> = {};
    weekTimes.forEach((t) => { const day = ymdLocal(new Date(t)); perDay[day] = (perDay[day] ?? 0) + 1; });
    const dayCounts: DayCount[] = Array.from({ length: 7 }, (_, i) => {
      const date = daysAgoStr(6 - i);
      const [y, m, d] = date.split("-").map(Number);
      return { day: DAY_LABELS[new Date(y, m - 1, d).getDay()], date, count: perDay[date] ?? 0 };
    });
    return { dayCounts, maxDay: Math.max(...dayCounts.map((d) => d.count), 1), todaySessions: dayCounts[6].count };
  }, [weekTimes]);
  const total = filteredSessions.length;

  const kpis = useMemo(() => {
    const uniqueEmails = new Set(filteredSessions.map((s) => s.email.toLowerCase())).size;
    const avgMatch = total
      ? Math.round(filteredSessions.reduce((sum, s) => sum + s.match_percent, 0) / total)
      : 0;
    return { uniqueEmails, avgMatch };
  }, [filteredSessions, total]);

  const storeStats = useMemo<StoreStat[]>(() => {
    const perStore = new Map<string, StoreStat>();
    for (const s of filteredSessions) { // newest first: the first one seen is the store's last
      if (!s.store_id) continue;
      const stat = perStore.get(s.store_id);
      if (stat) stat.count += 1;
      else perStore.set(s.store_id, { id: s.store_id, count: 1, last: s.created_at });
    }
    return [...perStore.values()].sort((a, b) => b.count - a.count);
  }, [filteredSessions]);

  const productStats = useMemo<ProductStat[]>(() => {
    const counts: Record<string, number> = {};
    const matchSums: Record<string, number> = {};
    const names: Record<string, string> = {}; // sessions arrive newest first: the first name seen is the latest
    filteredSessions.forEach((s) => {
      if (!names[s.matched_product_id] && s.product_name?.trim()) names[s.matched_product_id] = s.product_name.trim();
      counts[s.matched_product_id] = (counts[s.matched_product_id] ?? 0) + 1;
      matchSums[s.matched_product_id] = (matchSums[s.matched_product_id] ?? 0) + s.match_percent;
    });
    return Object.entries(counts)
      .map(([id, count]) => ({
        id,
        name: names[id] ?? productName(id),
        count,
        percent: total ? Math.round((count / total) * 100) : 0,
        avgMatch: Math.round((matchSums[id] ?? 0) / count),
      }))
      .sort((a, b) => b.count - a.count);
  }, [filteredSessions, total]);

  const extras = useMemo(() => {
    const emailSentCount = filteredSessions.filter((s) => s.email_sent === true).length;
    const emailDeliveryRate = total ? Math.round((emailSentCount / total) * 100) : 0;
    const codesGenerated = filteredSessions.filter((s) => s.discount_code != null).length;
    const codesUsed = filteredSessions.filter((s) => s.code_redeemed === true).length;

    const hourlyCounts: number[] = Array.from({ length: 24 }, (_, h) =>
      filteredSessions.filter((s) => new Date(s.created_at).getHours() === h).length,
    );
    const maxHourly = Math.max(...hourlyCounts, 1);
    const peakHour = hourlyCounts.indexOf(Math.max(...hourlyCounts));

    const matchBrackets: MatchBracket[] = [
      { label: "45–60%", min: 45, max: 60 },
      { label: "61–75%", min: 61, max: 75 },
      { label: "76–90%", min: 76, max: 90 },
      { label: "91–98%", min: 91, max: 98 },
    ].map((b) => ({
      ...b,
      count: filteredSessions.filter((s) => s.match_percent >= b.min && s.match_percent <= b.max).length,
    }));
    const maxBracket = Math.max(...matchBrackets.map((b) => b.count), 1);

    const emailFreq: Record<string, number> = {};
    filteredSessions.forEach((s) => {
      emailFreq[s.email.toLowerCase()] = (emailFreq[s.email.toLowerCase()] ?? 0) + 1;
    });
    const returningCount = Object.values(emailFreq).filter((n) => n > 1).length;

    return {
      emailSentCount, emailDeliveryRate,
      codesGenerated, codesUsed,
      hourlyCounts, peakHour, maxHourly,
      matchBrackets, maxBracket,
      returningCount,
    };
  }, [filteredSessions, total]);

  return { total, ...week, ...kpis, storeStats, productStats, ...extras };
};
