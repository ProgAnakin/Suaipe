import { splitProductName } from "@/lib/productText";
import { downloadTextFile, toCsv } from "@/lib/csv";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Ellipsis } from "lucide-react";
import type { Product } from "@/data/products";
import { Menu, MenuItem } from "@/components/staff/Layer";
import { Bones, None, Search, Seg, Warn } from "@/components/staff/parts";
import { auditStoreName, type AuditLogEntry } from "./managerDashboardUtils";

interface AuditLogTabProps {
  loading: boolean;
  error: boolean;
  entries: AuditLogEntry[];
  catalogProducts: Product[];
  onRefresh: () => void;
}

/** Rows drawn at once; the filter, the totals and the CSV always cover the whole history. */
const SHOWN_AT_ONCE = 200;

type ActionFilter = "all" | "activated" | "deactivated";

/** Today / Yesterday / 28 December — the bucket an entry is grouped under. */
function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, yest)) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(d.getFullYear() !== today.getFullYear() && { year: "numeric" }) });
}

function timeOnly(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** a deleted card is logged with new_active = false too, but nobody paused it */
const isPause = (e: AuditLogEntry) => e.new_active === false && e.action !== "quiz_card_delete";
/** only a toggle switches something on or off; the other entries of the quiz say what they were */
const actionLabel = (e: AuditLogEntry) =>
  ({ quiz_card_edit: "Question edited", quiz_card_reorder: "Questions reordered", quiz_card_delete: "Question deleted" } as Record<string, string>)[e.action ?? ""]
    ?? (e.new_active === true ? "Turned on" : e.new_active === false ? "Paused" : "Changed");

export const AuditLogTab = ({
  loading,
  error,
  entries,
  catalogProducts,
  onRefresh,
}: AuditLogTabProps) => {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ActionFilter>("all");
  const [shown, setShown] = useState(SHOWN_AT_ONCE);
  useEffect(() => { setShown(SHOWN_AT_ONCE); }, [search, filter]);

  const nameById = useMemo(
    () => new Map(catalogProducts.map((p) => [p.id, p.name])),
    [catalogProducts],
  );
  const entityLabel = useCallback(
    (id: string | null) => {
      if (!id) return "—";
      if (id.startsWith("quiz_card:")) {
        const rest = id.slice("quiz_card:".length);
        return rest === "batch" ? "Several quiz questions" : `Quiz question ${rest}`;
      }
      return nameById.get(id) ?? id;
    },
    [nameById],
  );

  // Summary counts — computed over ALL entries, independent of the active filter.
  const summary = useMemo(() => {
    let activated = 0;
    let deactivated = 0;
    const actors = new Set<string>();
    for (const e of entries) {
      if (e.new_active === true) activated++;
      else if (isPause(e)) deactivated++;
      if (e.user_email) actors.add(e.user_email);
    }
    return { total: entries.length, activated, deactivated, editors: actors.size };
  }, [entries]);

  // Apply the action filter + free-text search (product, author, store).
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      const isAct = e.new_active === true;
      if (filter === "activated" && !isAct) return false;
      if (filter === "deactivated" && !isPause(e)) return false;
      if (!q) return true;
      const hay = `${entityLabel(e.product_id)} ${e.user_email ?? ""} ${auditStoreName(e.store_id)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [entries, search, filter, entityLabel]);

  // Group the filtered list into ordered [dayLabel, entries] buckets.
  const groups = useMemo(() => {
    const map = new Map<string, AuditLogEntry[]>();
    for (const e of filtered.slice(0, shown)) {
      const key = dayLabel(e.created_at);
      const bucket = map.get(key);
      if (bucket) bucket.push(e);
      else map.set(key, [e]);
    }
    return Array.from(map.entries());
  }, [filtered, shown]);

  const exportCsv = () => {
    const headers = ["Date", "Time", "Product", "Action", "By", "Store"];
    const rows = filtered.map((e) => [
      new Date(e.created_at).toLocaleDateString("en-GB"), // ("Today" means nothing in a file)
      timeOnly(e.created_at),
      entityLabel(e.product_id),
      actionLabel(e),
      e.user_email ?? "—",
      auditStoreName(e.store_id),
    ]);
    downloadTextFile(`suaipe-catalog-history-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([headers, ...rows]));
  };

  const hasEntries = !loading && !error && entries.length > 0;

  return (
    <>
      <div className="s-top">
        <div>
          <h1 className="s-title">History</h1>
          <p className="s-sub">{hasEntries
            ? `${summary.total} changes by ${summary.editors} ${summary.editors === 1 ? "person" : "people"}: ${summary.activated} times on, ${summary.deactivated} paused.`
            : "Who turned a product or a question on or off, and when."}</p>
        </div>
      </div>

      {error && <Warn title="The history could not be loaded" action={<button type="button" className="s-btn is-quiet" onClick={onRefresh}>Try again</button>}>Check the connection.</Warn>}

      {hasEntries && (
        <div className="s-tools">
          <Search value={search} onChange={setSearch} placeholder="Product, person or store" />
          <Seg label="Show" value={filter} onChange={setFilter} options={[{ value: "all", word: "All" }, { value: "activated", word: "Turned on" }, { value: "deactivated", word: "Paused" }]} />
          <span className="s-sp" />
          <Menu label="More about the history" className="s-icon" align="end" word={<Ellipsis aria-hidden />}>
            <MenuItem onSelect={onRefresh}>Refresh</MenuItem>
            <MenuItem hint={`${filtered.length} changes, as shown here`} onSelect={exportCsv}>Export (CSV)</MenuItem>
          </Menu>
        </div>
      )}

      {loading ? <Bones label="Loading history" /> : error ? null : entries.length === 0 ? (
        <div className="s-group"><None art title="Nothing has changed yet">The next changes appear here.</None></div>
      ) : filtered.length === 0 ? (
        <div className="s-group"><None title="No change matches" action={<button type="button" className="s-btn is-quiet" onClick={() => { setSearch(""); setFilter("all"); }}>Show all</button>} /></div>
      ) : (
        <>
          {groups.map(([label, items]) => (
            <section key={label} className="s-block">
              <h2 className="s-head">{label} <span className="s-sub">{items.length}</span></h2>
              <ul className="s-group s-log">
                {items.map((e) => (
                  <li key={e.id} className="s-row">
                    <span className="s-main"><span className="s-strong">{splitProductName(entityLabel(e.product_id)).title}</span><span className="s-sub">{actionLabel(e)}{e.store_id && ` in ${auditStoreName(e.store_id)}`}</span><span className="s-sub s-only-phone">{e.user_email ?? "System"}</span></span>
                    <span className="s-end-col"><span>{timeOnly(e.created_at)}</span><span className="s-sub s-only-wide">{e.user_email ?? "System"}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {filtered.length > shown && <button type="button" className="s-btn mt-6" onClick={() => setShown((n) => n + SHOWN_AT_ONCE)}>Show older changes ({filtered.length - shown} more)</button>}
        </>
      )}
    </>
  );
};
