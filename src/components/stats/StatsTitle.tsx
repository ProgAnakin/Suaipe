import { useState } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import { Menu, MenuItem, Sheet } from "@/components/staff/Layer";
import { timeOnly } from "@/components/staff/days";
import { Field, Input } from "@/components/staff/parts";
import { STORES } from "@/data/stores";
import { day, periodWord, PERIODS } from "./periods";
import { storeName, todayStr } from "./types";
import type { StatsFilters } from "./useDashboardFilters";

interface StatsTitleProps {
  filters: StatsFilters;
  /** this account sees one store */
  locked: boolean;
  readAt: number;
  busy: boolean;
  onRefresh: () => void;
}

/** The title is the filter: what the numbers cover is always written, and tapping it changes it. */
export const StatsTitle = ({ filters, locked, readAt, busy, onRefresh }: StatsTitleProps) => {
  const { dateFrom, dateTo, filterStore, setDates } = filters;
  const [dates, setChoosing] = useState(false);
  const word = periodWord(filters), store = filterStore ? storeName(filterStore) : "All stores";
  return (
    <div className="s-top s-statstop">
      <h1 className="s-title">
        <Menu label={`${word}: choose the days`} className="s-pickword" word={<>{word}<ChevronDown aria-hidden /></>}>
          {PERIODS.map((p) => <MenuItem key={p.word} on={p.word === word} hint={p.word === "Today" ? undefined : `${day(p.from())} – ${day(todayStr())}`} onSelect={() => setDates(p.from(), todayStr(), p.id)}>{p.word}</MenuItem>)}
          <MenuItem on={filters.allTime} onSelect={filters.showAll}>All time</MenuItem>
          <hr />
          <MenuItem on={!filters.allTime && !PERIODS.some((p) => p.word === word)} onSelect={() => setChoosing(true)}>Choose the days…</MenuItem>
        </Menu>
        {locked ? <span>{store}</span> : (
          <Menu label={`${store}: choose the store`} className="s-pickword" word={<>{store}<ChevronDown aria-hidden /></>}>
            <MenuItem on={!filterStore} onSelect={() => filters.setFilterStore(null)}>All stores</MenuItem>
            {STORES.map((s) => <MenuItem key={s.id} on={s.id === filterStore} onSelect={() => filters.setFilterStore(s.id)}>{s.shortName}</MenuItem>)}
          </Menu>
        )}
      </h1>
      <button type="button" className="s-btn is-quiet s-fresh" onClick={onRefresh} disabled={busy} aria-label="Refresh"><RefreshCw className={busy ? "s-spin" : undefined} aria-hidden />{busy ? "Reading…" : readAt ? `Updated ${timeOnly(readAt)}` : "Refresh"}</button>
      {dates && (
        <Sheet title="Choose the days" short onClose={() => setChoosing(false)}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">{(p) => <Input {...p} type="date" value={dateFrom} onChange={(e) => setDates(e.target.value, dateTo)} />}</Field>
            <Field label="To">{(p) => <Input {...p} type="date" value={dateTo} onChange={(e) => setDates(dateFrom, e.target.value)} />}</Field>
          </div>
          {filters.dateRangeInvalid && <p role="alert" className="s-help is-bad">The end date is before the start date.</p>}
        </Sheet>
      )}
    </div>
  );
};
