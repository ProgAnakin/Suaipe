import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { splitProductName } from "@/lib/productText";
import { Menu, MenuItem } from "@/components/staff/Layer";
import { Bones, None, Search, Warn } from "@/components/staff/parts";
import { useAsk } from "@/components/staff/useAsk";
import { deleteProducts, parseCustomProduct, setHidden, type CustomProduct, type CustomProductRow } from "./customProducts";
import { ProductForm } from "./ProductForm";
import { ProductRow } from "./ProductRow";
import { useManagerKeybindings } from "./useManagerKeybindings";

/** The catalogue every store starts from: new products, texts, and what no store should show. Managers only. */
export const AllProducts = ({ title }: { title: ReactNode }) => {
  const [products, setProducts] = useState<CustomProduct[]>([]);
  const [hidden, setHiddenMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { ask, dialog } = useAsk();

  const fetchData = useCallback(async () => {
    const [customRes, globalRes] = await Promise.all([
      supabase.from("custom_products").select("*").order("created_at", { ascending: false }),
      supabase.from("product_global_status").select("product_id, hidden"),
    ]);
    setLoadError(!!customRes.error || !!globalRes.error);
    setProducts(((customRes.data ?? []) as CustomProductRow[]).map(parseCustomProduct));
    setHiddenMap(Object.fromEntries((globalRes.data ?? []).map((r) => [r.product_id, r.hidden])));
    setLoading(false);
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);
  const refresh = () => { setLoading(true); void fetchData(); };
  useManagerKeybindings({ onRefresh: refresh, onEscape: () => setPicked(null) });

  const toggleHidden = async (p: CustomProduct) => {
    const hide = !hidden[p.id], name = splitProductName(p.name).title;
    // Only hiding asks: it reaches every store. Showing it again harms nobody.
    if (hide && !await ask({ title: `Hide ${name} in all stores?`, text: "No kiosk suggests it any more, whatever each store has chosen.", yes: "Hide", destroy: true })) return;
    setSavingId(p.id);
    if (await setHidden(p.id, hide)) { setHiddenMap((prev) => ({ ...prev, [p.id]: hide })); toast.success(hide ? `${name} is hidden in all stores.` : `${name} is back in the stores.`); }
    else toast.error(hide ? "NOT hidden: customers still see it. Try again." : "Not saved. Try again.");
    setSavingId(null);
  };

  const word = search.trim().toLowerCase();
  const visible = products.filter((p) => (showArchived || p.status === "active") && p.name.toLowerCase().includes(word));
  /** what is ticked AND on screen: "Delete" never reaches a product the manager cannot see */
  const chosen = visible.filter((p) => picked?.has(p.id));
  const all = visible.length > 0 && chosen.length === visible.length;
  const archived = products.filter((p) => p.status === "archived").length;

  const bulkDelete = async () => {
    const n = chosen.length;
    if (!await ask({ title: `Delete ${n} product${n > 1 ? "s" : ""}?`, text: `${chosen.map((p) => splitProductName(p.name).title).join(", ")}: deleted for good, in every store. This cannot be undone.`, yes: "Delete", destroy: true })) return;
    setDeleting(true);
    const gone = await deleteProducts(chosen.map((p) => p.id));
    setDeleting(false);
    if (gone < n) toast.error(gone ? `Only ${gone} of ${n} products were deleted.` : "Nothing was deleted. Try again.");
    else toast.success(`${gone} product${gone > 1 ? "s" : ""} permanently deleted.`);
    if (!gone) return;
    setPicked(null);
    await fetchData();
  };

  const groups = [
    { word: "In the catalogue", rows: visible.filter((p) => p.status === "active" && !hidden[p.id]) },
    { word: "Hidden in all stores", rows: visible.filter((p) => p.status === "active" && hidden[p.id]) },
    { word: "Archived", rows: visible.filter((p) => p.status === "archived") },
  ].filter((g) => g.rows.length > 0);

  return (
    <>
      <div className="s-top"><div>{title}<p className="s-sub">The catalogue every store starts from. A change here reaches every store.</p></div>
        <button type="button" className="s-btn is-main" onClick={() => setAdding(true)}>New product</button></div>
      <div className="s-tools">
        <Search value={search} onChange={setSearch} placeholder="Search products" />
        <span className="s-sp" />
        {visible.length > 0 && <button type="button" className="s-btn is-quiet" onClick={() => setPicked(picked ? null : new Set())}>{picked ? "Cancel" : "Select"}</button>}
        <Menu label="More about the catalogue" className="s-icon" word={<Ellipsis aria-hidden />} align="end">
          <MenuItem onSelect={refresh}>Refresh</MenuItem>
          {archived > 0 && <MenuItem onSelect={() => setShowArchived((v) => !v)}>{showArchived ? "Hide archived" : `Show archived (${archived})`}</MenuItem>}
        </Menu>
      </div>

      {loading ? <Bones label="Loading products" />
        : loadError ? <Warn title="The catalogue could not be loaded" action={<button type="button" className="s-btn is-quiet" onClick={refresh}>Try again</button>}>Check the connection.</Warn>
        : visible.length === 0 ? <div className="s-group">{search ? <None title={`No product called “${search.trim()}”`} /> : <None title="The catalogue is empty" art>Without products the kiosk has nothing to suggest.</None>}</div>
        : groups.map((g) => (
          <section key={g.word} className="s-block is-list" aria-label={g.word}>
            <div className="s-colhead"><h2>{g.word} <span>{g.rows.length}</span></h2></div>
            <div className="s-group">
              {g.rows.map((p) => (
                <ProductRow key={p.id} id={p.id} name={p.name} image={p.image_url} topics={p.tags} on={p.status === "active" && !hidden[p.id]} notes={[]}
                  switchLabel="shown in the stores" saving={savingId === p.id} onToggle={p.status === "active" ? () => toggleHidden(p) : undefined}
                  price={p.price} open={open === p.id} picking={!!picked} picked={picked?.has(p.id)}
                  onOpen={() => (picked ? setPicked((prev) => { const next = new Set(prev); if (!next.delete(p.id)) next.add(p.id); return next; }) : setOpen(p.id))} />
              ))}
            </div>
          </section>
        ))}

      {picked && (
        <div className="s-savebar" role="region" aria-label="Selected products"><div>
          <p className="s-strong">{chosen.length ? `${chosen.length} selected` : "Touch the products to select"}</p>
          <button type="button" className="s-btn is-quiet" onClick={() => setPicked(new Set(all ? [] : visible.map((p) => p.id)))}>{all ? "Select none" : `Select all ${visible.length}`}</button>
          <button type="button" className="s-btn is-danger" disabled={!chosen.length || deleting} onClick={bulkDelete}>{deleting ? "Deleting…" : "Delete for good"}</button>
        </div></div>
      )}
      {(adding || open) && <ProductForm key={open} product={products.find((p) => p.id === open) ?? null} onClose={() => { setOpen(null); setAdding(false); }} onDone={fetchData} />}
      {dialog}
    </>
  );
};
