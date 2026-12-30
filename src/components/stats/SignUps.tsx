import { useEffect, useMemo, useState } from "react";
import { byDay, timeOnly } from "@/components/staff/days";
import { Left, None, Right, Search } from "@/components/staff/parts";
import { splitProductName } from "@/lib/productText";
import { sessionProductName, storeName, type ProductStat, type QuizSession } from "./types";

const PAGE_SIZE = 20;

export const SignUpRow = ({ s, manyStores }: { s: QuizSession; manyStores: boolean }) => {
  const name = [s.nome, s.cognome].filter(Boolean).join(" ");
  return (
    <div className="s-row s-signup">
      <span className="s-main">{name && <span className="s-strong">{name}</span>}<span className={name ? "s-sub" : "s-strong"}>{s.email}</span></span>
      <span className="s-main s-what"><span>{splitProductName(sessionProductName(s)).title}</span><span className="s-sub">{s.match_percent}% match, {!s.discount_code ? "no code" : s.code_redeemed ? "code used" : "code not used"}</span></span>
      <span className="s-end-col"><span>{timeOnly(s.created_at)}</span>{manyStores && s.store_id && <span className="s-sub">{storeName(s.store_id)}</span>}</span>
    </div>
  );
};

interface SignUpsProps {
  sessions: QuizSession[];
  products: ProductStat[];
  /** where and when, in words */
  scope: string;
  manyStores: boolean;
  search: string;
  onSearch: (search: string) => void;
  onBack: () => void;
  onExport: () => void;
}

/** Everybody behind the numbers, for the days and the store of the title. */
export const SignUps = ({ sessions, products, scope, manyStores, search, onSearch, onBack, onExport }: SignUpsProps) => {
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [search, sessions]);

  const found = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return sessions;
    // the ranking counts a product under its latest name: a tap there must also find its leads saved under an older one
    const latestName = new Map(products.map((p) => [p.id, p.name.toLowerCase()]));
    return sessions.filter((s) => {
      const name = `${s.nome ?? ""} ${s.cognome ?? ""}`.toLowerCase();
      return (
        s.email.toLowerCase().includes(q) ||
        sessionProductName(s).toLowerCase().includes(q) ||
        latestName.get(s.matched_product_id)?.includes(q) ||
        name.includes(q)
      );
    });
  }, [sessions, search, products]);
  const pages = Math.ceil(found.length / PAGE_SIZE), from = page * PAGE_SIZE;

  return (
    <>
      <button type="button" className="s-back" onClick={onBack}><Left aria-hidden /> Stats</button>
      <div className="s-top"><div><h1 className="s-title">Sign-ups</h1><p className="s-sub">{search.trim() ? `${found.length} of ${sessions.length}` : sessions.length}, {scope}</p></div></div>
      <div className="s-tools"><Search value={search} onChange={onSearch} placeholder="Name or product" label="Name, e-mail or product" /><span className="s-sp" /><button type="button" className="s-btn" onClick={onExport}>Export</button></div>
      {found.length === 0 && <div className="s-group"><None title="Nobody found">Try a name, an e-mail or a product.</None></div>}
      {byDay(found.slice(from, from + PAGE_SIZE)).map(([label, rows]) => (
        <section key={label} className="s-day" aria-label={label}><h2>{label}</h2><div className="s-group">{rows.map((s) => <SignUpRow key={s.id} s={s} manyStores={manyStores} />)}</div></section>
      ))}
      {pages > 1 && (
        <nav className="s-pager" aria-label="Pages"><span className="s-sub">{from + 1}–{Math.min(from + PAGE_SIZE, found.length)} of {found.length}</span>
          <button type="button" className="s-icon" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><Left aria-hidden /></button>
          <button type="button" className="s-icon" aria-label="Next page" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}><Right aria-hidden /></button></nav>
      )}
    </>
  );
};
