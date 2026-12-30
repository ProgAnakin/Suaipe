import { useEffect, useState } from "react";
import { Ellipsis } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { splitProductName } from "@/lib/productText";
import { byDay, timeOnly } from "@/components/staff/days";
import { Dialog, Menu, MenuItem, Sheet } from "@/components/staff/Layer";
import { Bones, Left, None, Right, Search, Warn } from "@/components/staff/parts";
import { useWide } from "@/components/staff/useWide";
import { FilterSheet } from "./sessions/FilterSheet";
import { Ticket } from "./sessions/Ticket";
import { Totals } from "./sessions/Totals";
import { canResendEmail, getSessionStatus, hoursUntilExpiry, isCodeExpired, SESSION_SELECT, STATUS_WORDS, storeName, type Session } from "./sessions/types";
import { useSessionsData } from "./sessions/useSessionsData";

interface SessionsTabProps {
  storeId: string;
  isGlobal: boolean;
}

/** One word for the till, coloured only when it matters. */
function stateOf(s: Session): [string, string] {
  if (!s.discount_code) return getSessionStatus(s) === "processing" ? ["is-wait", "Being sent"] : ["is-bad", "No code"];
  if (s.code_redeemed) return ["is-plain", "Used"];
  if (isCodeExpired(s)) return ["is-plain", "Expired"];
  const left = hoursUntilExpiry(s);
  return left !== null && left <= 4 ? ["is-wait", `${left} h left`] : ["is-ok", "Valid"];
}

/** Who signed up, and whether their code may be accepted. */
export const SessionsTab = ({ storeId, isGlobal }: SessionsTabProps) => {
  const data = useSessionsData({ storeId, isGlobal });
  const { sessions, totalCount, loading, loadError, answerFor, search, setSearch, statusFilter, setStatusFilter, safePage, totalPages, setCurrentPage, counts } = data;
  const wide = useWide("(min-width:1000px)");
  const [sheet, setSheet] = useState<"filter" | "totals" | null>(null);
  const [usedHere, setUsedHere] = useState<string | null>(null);

  // The open ticket follows its row by id. A new sign-up may push the row to the next page: the ticket stays. Another search,
  // filter or page closes it, unless its row is there again: an old "Valid" must never stand beside a new question.
  const question = JSON.stringify([search, statusFilter, safePage, data.filterDateFrom, data.filterDateTo, data.filterProductId, data.filterMatchMin, data.filterMatchMax]);
  const [opened, setOpened] = useState<{ row: Session; question: string } | null>(null);
  const open = opened && (sessions.find((s) => s.id === opened.row.id) ?? (opened.question === question ? opened.row : null));
  const show = (row: Session) => setOpened({ row, question });

  // A code typed at the till opens its ticket by itself; the field keeps the focus.
  const only = wide && search.trim() !== "" && answerFor === search && totalCount === 1 ? sessions[0] : undefined;
  const onlyId = only?.id;
  useEffect(() => { if (only) show(only); }, [onlyId]); // eslint-disable-line react-hooks/exhaustive-deps

  /** after a write: what the database says now, also when the row has left the list */
  const reread = async (id: string) => {
    const { data: row } = await supabase.from("quiz_sessions").select(SESSION_SELECT).eq("id", id).maybeSingle();
    if (row) setOpened((o) => (o?.row.id === id ? { ...o, row: row as Session } : o));
  };
  const redeem = async (s: Session) => { if (await data.markRedeemed(s)) setUsedHere(s.id); await reread(s.id); };
  const resend = async (s: Session) => { await data.resendEmail(s); await reread(s.id); };

  const store = storeName(storeId), where = isGlobal ? "All stores" : store;
  const day = (iso: string) => iso.split("-").reverse().join("/");
  const filtered = [
    statusFilter !== "all" && STATUS_WORDS[statusFilter],
    data.filterDateFrom && `from ${day(data.filterDateFrom)}`, data.filterDateTo && `to ${day(data.filterDateTo)}`,
    data.filterProductId && splitProductName(data.productOptions.find((p) => p.id === data.filterProductId)?.name ?? data.filterProductId).title,
    data.filterMatchMin && `match from ${data.filterMatchMin}%`, data.filterMatchMax && `match to ${data.filterMatchMax}%`,
  ].filter(Boolean).join(", ");
  const showAll = () => { data.clearAdvanced(); setStatusFilter("all"); };
  const from = (safePage - 1) * 20 + 1;

  const ticket = open && (
    <Ticket key={open.id} session={open} image={data.productOptions.find((p) => p.id === open.matched_product_id)?.image_url ?? null} justUsed={usedHere === open.id} manyStores={isGlobal}
      copied={data.copiedCode === open.discount_code} onCopy={() => data.copyCode(open.discount_code!)} redeeming={data.redeemingId === open.id} onRedeem={() => redeem(open)}
      resending={data.resendingId === open.id} busy={data.resendingId !== null} onResend={() => resend(open)} />
  );

  return (
    <>
      <div className="s-top"><div><h1 className="s-title">{isGlobal ? "Customers" : `Customers in ${store}`}</h1>
        <p className="s-sub">{counts.all > 0 ? `${counts.all} sign-ups${isGlobal ? " in all stores" : ""}. ` : ""}A code works once, for 24 hours.</p></div></div>
      <div className="s-split">
        <div>
          <div className="s-tools">
            <Search value={search} onChange={setSearch} placeholder="Code or name" label="Code, name or e-mail" />
            <button type="button" className="s-btn" onClick={() => setSheet("filter")}>Filter</button>
            <Menu label="More about the customers" className="s-icon" word={<Ellipsis aria-hidden />} align="end">
              <MenuItem onSelect={data.refreshAll}>Refresh</MenuItem>
              <MenuItem onSelect={() => { if (wide) setOpened(null); else setSheet("totals"); }}>Totals</MenuItem>
              <MenuItem hint={`Every sign-up of ${isGlobal ? "all stores" : store}`} disabled={data.exporting} onSelect={data.exportToCSV}>{data.exporting ? "Exporting…" : "Export (CSV)"}</MenuItem>
              <hr />
              <MenuItem danger hint="Keeps the last 7 days" onSelect={data.openPurgeModal}>Delete old sign-ups</MenuItem>
            </Menu>
          </div>

          {loadError && !loading && <Warn wait title="The sign-ups could not be read just now" action={<button type="button" className="s-btn is-quiet" onClick={data.refreshAll}>Try again</button>}>What you see may be old or incomplete.</Warn>}
          {counts.resend > 0 && !filtered && !search.trim() && (
            <p className="s-note"><span className="s-state is-bad">{counts.resend} customer{counts.resend > 1 ? "s" : ""} did not get the e-mail</span><button type="button" className="s-btn is-quiet" onClick={() => { data.clearAdvanced(); setSearch(""); setStatusFilter("resend"); }}>Show</button></p>
          )}
          {filtered && <p className="s-note"><span><b className="s-strong">Only:</b> {filtered}</span><button type="button" className="s-btn is-quiet" onClick={showAll}>Show all</button></p>}

          {loading && sessions.length === 0 ? <Bones label="Loading sign-ups" />
            : sessions.length === 0 ? (loadError ? null : <div className="s-group">{search.trim()
                ? <None title={isGlobal ? "Nobody found" : `Not found in ${store}`}>{isGlobal ? "Check the code, the name or the e-mail." : "A code from another store does not appear here."}</None>
                : filtered ? <None title="Nobody matches this filter" action={<button type="button" className="s-btn is-quiet" onClick={showAll}>Show all</button>} />
                : <None title="No sign-ups yet" art>Customers appear here by themselves, as soon as they ask for a code.</None>}</div>)
            : byDay(sessions).map(([label, rows]) => (
              <section key={label} className="s-day" aria-label={label}>
                <h2>{label}</h2>
                <div className="s-group">
                  {rows.map((s) => {
                    const [look, word] = stateOf(s);
                    return (
                      <button key={s.id} type="button" className={`s-row ${open?.id === s.id ? "is-on" : ""}`} aria-expanded={open?.id === s.id} onClick={() => { if (open?.id === s.id) setOpened(null); else show(s); }}>
                        <span className="s-main"><span className="s-strong">{[s.nome, s.cognome].filter(Boolean).join(" ") || s.email}</span>
                          <span className="s-sub">{s.discount_code ?? (canResendEmail(s) || getSessionStatus(s) !== "processing" ? "E-mail not sent" : s.email)}{s.discount_code && !s.email_sent && getSessionStatus(s) !== "processing" && ", no e-mail"}</span></span>
                        <span className="s-end-col"><span className={`s-state ${look}`}>{word}</span><span className="s-sub">{isGlobal && s.store_id ? `${storeName(s.store_id)}, ` : ""}{timeOnly(s.created_at)}</span></span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}

          {totalPages > 1 && sessions.length > 0 && (
            <nav className="s-pager" aria-label="Pages"><span className="s-sub">{from}–{Math.min(from + 19, totalCount)} of {totalCount}</span>
              <button type="button" className="s-icon" aria-label="Previous page" disabled={safePage === 1} onClick={() => setCurrentPage(safePage - 1)}><Left aria-hidden /></button>
              <button type="button" className="s-icon" aria-label="Next page" disabled={safePage === totalPages} onClick={() => setCurrentPage(safePage + 1)}><Right aria-hidden /></button></nav>
          )}
        </div>
        {wide && <div className="s-beside">{ticket ? <section aria-label="Code">{ticket}</section> : <Totals data={data} where={where} />}</div>}
      </div>

      {!wide && ticket && <Sheet title="Code" onClose={() => setOpened(null)}>{ticket}</Sheet>}
      {sheet === "filter" && <FilterSheet data={data} onClose={() => setSheet(null)} />}
      {sheet === "totals" && <Sheet title="Totals" onClose={() => setSheet(null)}><Totals data={data} where={where} /></Sheet>}
      {data.showPurgeModal && data.purgePreviewCount !== null && (data.purgePreviewCount === 0
        ? <Dialog title="Nothing to delete" text={`${where}: every sign-up is from the last 7 days.`} yes="OK" no="" onYes={() => data.setShowPurgeModal(false)} onNo={() => data.setShowPurgeModal(false)} />
        : <Dialog title={`Delete ${data.purgePreviewCount} old sign-up${data.purgePreviewCount > 1 ? "s" : ""}?`} destroy yes="Delete" busy={data.purging ? "Deleting…" : undefined} onYes={data.executePurge} onNo={() => data.setShowPurgeModal(false)}
            text={<>Everything older than 7 days, {isGlobal ? <b className="s-strong">in all stores</b> : <>in <b className="s-strong">{store}</b></>}: names, e-mails and codes. This cannot be undone. If you still need them, export them first.</>} />)}
    </>
  );
};
