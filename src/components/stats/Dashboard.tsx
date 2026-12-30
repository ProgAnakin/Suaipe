import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import type { StaffRole } from "@/components/manager/RoleGate";
import { whenInside } from "@/components/staff/days";
import { None, Warn } from "@/components/staff/parts";
import { StaffShell } from "@/components/staff/StaffShell";
import { useAsk } from "@/components/staff/useAsk";
import { useIdleLogout } from "@/hooks/useIdleLogout";
import { splitProductName } from "@/lib/productText";
import { endStaffSession } from "@/lib/staffSession";
import { BarRow, Columns, Funnel, type Column } from "./charts";
import { periodWord } from "./periods";
import { SignUpRow, SignUps } from "./SignUps";
import { StatsTitle } from "./StatsTitle";
import { dayColumns, exportCSV, storeName, todayStr, type DayCount } from "./types";
import { useDashboardData } from "./useDashboardData";
import { useDashboardFilters } from "./useDashboardFilters";
import { useDashboardMetrics } from "./useDashboardMetrics";

const TOP = 5;
/** Under this many, a share or a busiest hour is chance, not a habit. */
const FEW = 20;
const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;

const asColumns = (days: DayCount[]): Column[] => days.map((d, i) => {
  const [y, m, n] = d.date.split("-").map(Number), date = new Date(y, m - 1, n), open = d.date === todayStr();
  // many days: a date every week, counted back from the last one so that it is always written
  const label = days.length <= 10 ? (open ? "Today" : d.day) : (days.length - 1 - i) % 7 === 0 ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
  return { key: d.date, count: d.count, open, label, name: date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) };
});

/** /stats: how many signed up, on which days, where, for which product, and where the others stopped. */
export const Dashboard = ({ userRole, onLogout }: { userRole: StaffRole; onLogout: () => void }) => {
  useIdleLogout(onLogout);
  const locked = userRole.role === "consulente_responsabile";
  const filters = useDashboardFilters(locked ? userRole.store_id : null);
  const { dateFrom, dateTo, filterStore, dateRangeInvalid } = filters;
  const { sessions, weekTimes, funnel, loading, hasError, truncated, readAt, refetch } = useDashboardData({ dateFrom, dateTo, filterStore, dateRangeInvalid });
  const m = useDashboardMetrics(sessions, weekTimes);

  // the list of people is a page of its own: Back returns to the numbers
  const [params, setParams] = useSearchParams();
  const listed = params.get("view") === "signups";
  const [search, setSearch] = useState("");
  const [allProducts, setAllProducts] = useState(false);
  const { ask, dialog } = useAsk();
  useEffect(() => { window.scrollTo(0, 0); }, [listed]);
  const view = (list: boolean, find = "") => { setSearch(find); setParams((prev) => { const next = new URLSearchParams(prev); if (list) next.set("view", "signups"); else next.delete("view"); return next; }); };

  const period = periodWord(filters), where = filterStore ? storeName(filterStore) : "all stores";
  const scope = `${filters.allTime ? "all time" : period.replace(/^(Last|This|Today|Since|Until)/, (w) => w.toLowerCase())}, ${where}`;
  const exportAll = async () => {
    if (await ask({
      title: `Export ${sessions.length} sign-up${sessions.length === 1 ? "" : "s"}?`, yes: "Export",
      text: <><b className="s-strong">{period}, {where}.</b><br />The file holds customers' names and e-mail addresses. GDPR: do not share it, do not keep it longer than you need it, and delete it after use.</>,
    })) exportCSV(sessions, dateFrom || undefined, dateTo || undefined);
  };

  const ownDays = useMemo(() => (dateFrom === dateTo ? null : dayColumns(sessions.map((s) => s.created_at), dateFrom, dateTo)), [sessions, dateFrom, dateTo]);
  const days = asColumns(ownDays ?? m.dayCounts);
  const open = m.hourlyCounts.flatMap((n, h) => (n ? [h] : []));
  const hours: Column[] = open.length ? m.hourlyCounts.slice(open[0], open.at(-1)! + 1).map((count, i) => {
    const h = open[0] + i;
    return { key: h, count, label: i % 3 === 0 ? hour(h) : "", name: hour(h), strong: h === m.peakHour };
  }) : [];
  const products = allProducts ? m.productStats : m.productStats.slice(0, TOP);
  const manyStores = !filterStore;

  const section = (title: ReactNode, children: ReactNode, className?: string) => <section className={className}><h2 className="s-head">{title}</h2>{children}</section>;
  const stores = () => section("Stores", (
    <div className="s-group">{m.storeStats.map((s) => <BarRow key={s.id} word={storeName(s.id)} sub={`The last one ${whenInside(s.last)}`} count={s.count} max={m.storeStats[0].count} onClick={() => filters.setFilterStore(s.id)} />)}</div>
  ));
  const productList = () => section("Products", (
    <div className="s-group">
      {products.map((p) => {
        const { title, kind } = splitProductName(p.name);
        return <BarRow key={p.id} word={title} sub={allProducts ? `${p.percent}% of all, average match ${p.avgMatch}%` : kind} count={p.count} max={m.productStats[0].count} onClick={() => view(true, p.name)} />;
      })}
      {m.productStats.length > TOP && <button type="button" className="s-row s-all" onClick={() => setAllProducts(!allProducts)}>{allProducts ? "Show fewer" : `Show all ${m.productStats.length}`}</button>}
    </div>
  ), "is-early");
  const stops = () => section("Where people stop", funnel && funnel.started + funnel.resultShown + funnel.claimed > 0
    ? <Funnel funnel={funnel} /> : <div className="s-group"><None title="No funnel data">Nothing was recorded for these days.</None></div>);
  const times = () => section("When they come", (
    <div className="s-group s-chart"><p className="s-sub">{m.total >= FEW ? `Most between ${hour(m.peakHour)} and ${hour(m.peakHour + 1)}, in the time of this device.` : "In the time of this device."}</p><Columns columns={hours} title="Sign-ups per hour of the day" pale /></div>
  ));
  const matches = () => section("How well the products matched", (
    <div className="s-group">{[...m.matchBrackets].reverse().map((b) => <BarRow key={b.label} word={b.label} count={b.count} max={m.maxBracket} value={<>{b.count}{m.total >= FEW && <span className="s-sub">, {Math.round((b.count / m.total) * 100)}%</span>}</>} />)}</div>
  ));
  const more = () => section("More numbers", (
    <dl className="s-group s-figures">
      <div><dt>E-mails sent</dt><dd>{m.emailSentCount} of {m.total}</dd></div>
      <div><dt>Codes used in store</dt><dd>{m.codesUsed} of {m.codesGenerated}{m.codesGenerated >= FEW && `, ${Math.round((m.codesUsed / m.codesGenerated) * 100)}%`}</dd></div>
      <div><dt>Different e-mail addresses</dt><dd>{m.uniqueEmails}</dd></div>
      <div><dt>Signed up more than once</dt><dd>{m.returningCount}</dd></div>
      <div><dt>Average match</dt><dd>{m.avgMatch}%</dd></div>
      <div><dt>Today</dt><dd>{m.todaySessions}</dd></div>
    </dl>
  ));
  const latest = () => section(<><span>Latest sign-ups</span><button type="button" className="s-btn is-quiet" onClick={exportAll}>Export</button></>, (
    <div className="s-group">{sessions.slice(0, 5).map((s) => <SignUpRow key={s.id} s={s} manyStores={manyStores} />)}
      <button type="button" className="s-row s-all" onClick={() => view(true)}>{m.total > 5 ? `See all ${m.total}` : "Search"}</button></div>
  ), manyStores ? "is-whole is-last" : "is-last");

  let body;
  if (dateRangeInvalid) body = <Warn wait title="The end date is before the start date">Tap the days above to correct them.</Warn>;
  else if (hasError && !loading) body = <Warn title="Unable to load data" action={<button type="button" className="s-btn is-quiet" onClick={() => refetch()}>Try again</button>}>Check the connection.</Warn>;
  else if (loading) body = (
    <div role="status" aria-label="Loading stats"><div className="s-answer"><div><span className="s-bone" style={{ width: 170, height: 76 }} /></div><span className="s-bone s-tall" /></div>
      <div className="s-cells"><span className="s-bone s-tall" /><span className="s-bone s-tall" /></div></div>
  );
  else if (m.total === 0) body = <>
    <div className="s-group"><None art title={filters.allTime ? "No sign-ups yet" : "No sign-ups in this period"} action={!filters.allTime && <button type="button" className="s-btn is-quiet" onClick={filters.showAll}>Show all time</button>}>
      {funnel && funnel.claimed > 0 ? "Customers asked for a code in these days, but their sign-ups are no longer stored." : funnel && funnel.started > 0 ? "People started the quiz, but nobody asked for the code." : filters.allTime ? "They appear here as soon as a customer finishes the quiz and asks for the code." : "Nobody started the quiz either."}</None></div>
    {funnel && funnel.started > 0 && <div className="s-cells"><section className="is-whole"><h2 className="s-head">Where people stop</h2><Funnel funnel={funnel} /></section></div>}
  </>;
  else body = <>
    {truncated && <Warn wait title="More sign-ups exist than can be counted here">These numbers cover the newest {m.total.toLocaleString("en-GB")}. Choose fewer days or one store.</Warn>}
    <div className="s-answer">
      <div>
        <p><span className="s-big">{m.total}</span><span className="s-head">{m.total === 1 ? "sign-up" : "sign-ups"}</span></p>
        <p className="s-sub">The last one {whenInside(sessions[0].created_at)}{manyStores && sessions[0].store_id && `, ${storeName(sessions[0].store_id)}`}</p>
      </div>
      <figure>{!ownDays && <figcaption className="s-sub">Last 7 days</figcaption>}<Columns columns={days} title={ownDays ? `Sign-ups per day, ${period}` : "Sign-ups per day, last 7 days"} /></figure>
    </div>

    <div className="s-cells">
      <div className="s-lane">{manyStores ? <>{stores()}{stops()}{times()}</> : <>{productList()}{times()}{latest()}</>}</div>
      <div className="s-lane">{manyStores ? <>{productList()}{more()}{matches()}</> : <>{stops()}{matches()}{more()}</>}</div>
      {manyStores && latest()}
    </div>
  </>;

  return (
    <StaffShell role={userRole.role} storeId={userRole.store_id} place="stats" onSignOut={async () => { await endStaffSession(); onLogout(); }}>
      {listed && !loading && !hasError && !dateRangeInvalid && m.total > 0
        ? <SignUps sessions={sessions} products={m.productStats} scope={scope} manyStores={manyStores} search={search} onSearch={setSearch} onBack={() => view(false)} onExport={exportAll} />
        : <><StatsTitle filters={filters} locked={locked} readAt={hasError ? 0 : readAt} busy={loading} onRefresh={() => refetch(true)} />{body}</>}
      {dialog}
    </StaffShell>
  );
};
