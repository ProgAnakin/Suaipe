import type { useSessionsData } from "./useSessionsData";

interface TotalsProps { data: ReturnType<typeof useSessionsData>; where: string }

/** The numbers of the codes: always of everything, whatever the list is filtered by. */
export const Totals = ({ data: d, where }: TotalsProps) => {
  const rows: [string, React.ReactNode, string?][] = [
    ["Codes used", `${d.redemptionUsed} of ${d.redemptionTotal}, ${d.redemptionPct}%`],
    ["Codes expired without being used", d.expiredReusable, "You may still accept them"],
    ["E-mails sent", d.counts.sent],
    ["E-mails not sent", d.counts.no_email + d.counts.failed],
    ["Saw a result and left", d.negadoCount, "They did not ask for the code"],
    ["Left their details, but have no code", d.localNegado],
  ];
  return (
    <section aria-label="Totals" className="s-totals">
      <h2 className="s-head">Totals</h2>
      <p className="s-sub mb-3">{where}. They update by themselves.</p>
      <dl className="s-group">
        {rows.map(([word, value, hint]) => <div key={word} className="s-row"><dt className="s-main"><span>{word}</span>{hint && <span className="s-sub">{hint}</span>}</dt><dd className="s-strong">{value}</dd></div>)}
      </dl>
    </section>
  );
};
