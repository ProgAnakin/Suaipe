import type { CSSProperties, ReactNode } from "react";
import { Right } from "@/components/staff/parts";
import type { FunnelCounts } from "./types";

// One colour = one series, so no legend. The numbers are written; the bars only make them comparable.

export interface Column {
  key: string | number;
  count: number;
  /** under the column; "" = none, there is no room for all */
  label: string;
  /** what a screen reader says for it */
  name: string;
  /** today: not over yet */
  open?: boolean;
  /** the strongest one, among pale others */
  strong?: boolean;
}

/** Few days: every number. Many: the highest, and today's. */
export const Columns = ({ columns, title, pale }: { columns: Column[]; title: string; pale?: boolean }) => {
  const max = Math.max(...columns.map((c) => c.count), 1), few = columns.length <= 10, peak = columns.findIndex((c) => c.count === max);
  return (
    <ol className={`s-columns ${few ? "" : "is-many"} ${pale ? "is-pale" : ""}`} aria-label={title}>
      {columns.map((c, i) => (
        <li key={c.key} aria-label={`${c.name}: ${c.count}`} className={c.open ? "is-open" : c.strong ? "is-strong" : undefined}>
          <span aria-hidden>{few || i === peak || c.open ? c.count : ""}</span>
          <i style={{ "--part": c.count / max } as CSSProperties} />
          <span className="s-cap" aria-hidden>{c.label}{c.open && few && <small>so far</small>}</span>
        </li>
      ))}
    </ol>
  );
};

interface BarRowProps { word: ReactNode; sub?: ReactNode; count: number; max: number; value?: ReactNode; onClick?: () => void; label?: string }

export const BarRow = ({ word, sub, count, max, value = count, onClick, label }: BarRowProps) => {
  const inside = <>
    <span className="s-main"><span className="s-strong">{word}</span>{sub && <span className="s-sub">{sub}</span>}</span>
    <span className="s-bar8" aria-hidden><i style={{ width: `${max ? (count / max) * 100 : 0}%` }} /></span>
    <span className="s-strong s-num s-amount">{value}</span>
  </>;
  return onClick
    ? <button type="button" className="s-row s-ranked" onClick={onClick} aria-label={label}>{inside}<Right className="s-go" aria-hidden /></button>
    : <div className="s-row s-ranked">{inside}</div>;
};

const share = (part: number, whole: number) => Math.min(100, Math.round((part / whole) * 100));

/** Three steps on one scale; the pale part is who left there. */
export const Funnel = ({ funnel }: { funnel: FunnelCounts }) => {
  const { started, resultShown, claimed } = funnel;
  const steps = [
    { word: "Started the quiz", count: started, before: started, left: "" },
    { word: "Saw a product", count: resultShown, before: started, left: "left during the questions" },
    { word: "Asked for the code", count: claimed, before: resultShown, left: "saw it and left" },
  ];
  // an event can be lost on the way: more people at a step than at the one before is not a loss, and no bar is longer than the scale
  const max = Math.max(started, resultShown, claimed, 1);
  return (
    <div className="s-group s-funnel">
      {steps.map(({ word, count, before, left }) => (
        <div key={word}>
          <p><span className="s-strong">{word}</span><span className="s-strong s-num">{count}</span></p>
          <div aria-hidden><i style={{ width: `${(count / max) * 100}%` }} />{before > count && <i className="is-lost" style={{ width: `${((before - count) / max) * 100}%` }} />}</div>
          {left && before > count && <p className="s-sub">{before - count} {left}</p>}
        </div>
      ))}
      <p className="s-sum">{resultShown > 0 && <><b className="s-strong">{claimed} of {resultShown}</b> who saw a product asked for the code, {share(claimed, resultShown)}%.</>}{started > 0 && <span className="block">Of all who started the quiz: {share(claimed, started)}%.</span>}</p>
    </div>
  );
};
