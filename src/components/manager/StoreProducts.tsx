import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { toast } from "sonner";
import { getStoreById } from "@/data/stores";
import { downloadTextFile, parseCsv, toCsv } from "@/lib/csv";
import { splitProductName } from "@/lib/productText";
import { Menu, MenuItem, Sheet } from "@/components/staff/Layer";
import { Bones, None, Pick, Search, Warn } from "@/components/staff/parts";
import { useWide } from "@/components/staff/useWide";
import { fromCatalogue, type CustomProduct } from "./customProducts";
import { FaqSheet } from "./FaqSheet";
import { faqOfProduct, isValidPrice, withCurrency, type FaqData, type SettingsMap } from "./managerDashboardUtils";
import { PriceField } from "./PriceField";
import { PriceListSheet, type CsvPriceUpdate } from "./PriceListSheet";
import { ProductForm } from "./ProductForm";
import { ProductPanel } from "./ProductPanel";
import { ProductRow } from "./ProductRow";
import { SendToStoreSheet } from "./SendToStoreSheet";
import { UndoSnackbar } from "./UndoSnackbar";
import { useManagerKeybindings } from "./useManagerKeybindings";
import type { useProductCatalog } from "./useProductCatalog";
import { useUndoToggle } from "./useUndoToggle";

interface StoreProductsProps {
  storeId: string;
  /** a store responsible: no photos (the storage takes them from managers only), nothing sent to other stores, no common texts */
  locked: boolean;
  title: ReactNode;
  catalog: ReturnType<typeof useProductCatalog>;
}

/** What the kiosk of one store may suggest, at which price. */
export const StoreProducts = ({ storeId, locked, title, catalog }: StoreProductsProps) => {
  const { settings, priceOverrides, imageOverrides, videoOverrides, discountOverrides, faqOverrides, updatedAtMap, customProducts: products, hiddenEverywhere, loading, savingId, saveError } = catalog;
  const store = getStoreById(storeId)?.shortName ?? storeId;
  const wide = useWide("(min-width:1100px)");

  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [faqId, setFaqId] = useState<string | null>(null);
  const [form, setForm] = useState<{ product: CustomProduct | null } | null>(null);
  /** null = not choosing */
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [intent, setIntent] = useState<"activate" | "pause" | null>(null);
  const [working, setWorking] = useState(false);
  const [sending, setSending] = useState(false);
  const [sheet, setSheet] = useState<"send" | "prices" | null>(null);
  const [prices, setPrices] = useState<{ updates: CsvPriceUpdate[]; ignored: number; error: string | null }>({ updates: [], ignored: 0, error: null });
  const file = useRef<HTMLInputElement>(null);
  const aside = useRef<HTMLElement>(null);

  const undo = useUndoToggle(async (entry) => { await catalog.saveProductActive(entry.productId, entry.restoredValue); });

  // Another store: nothing chosen, open or to be undone comes along.
  const { disarm } = undo;
  useEffect(() => () => { disarm(); setPicked(null); setIntent(null); setOpenId(null); setFaqId(null); setSheet(null); }, [storeId, disarm]);

  // A product stays where it was when the list was read: what was just paused does not run away from under the finger.
  const [placed, setPlaced] = useState<{ loading: boolean; settings: SettingsMap }>({ loading, settings });
  if (placed.loading !== loading) setPlaced({ loading, settings });

  const isOn = (id: string) => settings[id] !== false;
  const priceOf = (p: { id: string; price: string }) => priceOverrides[p.id] ?? p.price;
  const nameOf = (id: string) => splitProductName(products.find((p) => p.id === id)?.name ?? id).title;

  const toggle = async (id: string) => {
    const before = isOn(id);
    if (await catalog.saveProductActive(id, !before)) undo.arm({ productId: id, restoredValue: before });
  };

  const priceField = (p: { id: string; price: string }) => (
    <PriceField key={`${storeId}-${p.id}`} name={nameOf(p.id)} price={priceOf(p)} error={catalog.priceError} onStart={() => catalog.setPriceError(null)} onSave={(v) => catalog.savePriceOverride(p.id, v)} />
  );

  const saveFaq = async (id: string, faq: FaqData) => {
    const own = faqOfProduct(products.find((p) => p.id === id)?.faq);
    const untouched = !faqOverrides[id] && JSON.stringify(faq) === JSON.stringify(own); // nothing of the store's to keep
    if (untouched || await catalog.saveFaq(id, faq)) setFaqId(null);
  };

  const applyIntent = async () => {
    setWorking(true);
    let done = 0;
    for (const id of selection) {
      if (!await catalog.saveProductActive(id, intent === "activate")) break; // it has said why; do not hammer a server that is not answering
      done++;
    }
    setWorking(false);
    setIntent(null);
    if (done < selection.length) return toast.error(`${selection.length - done} of ${selection.length} products were NOT changed.`);
    toast.success(`${done} product${done > 1 ? "s" : ""} ${intent === "activate" ? "activated" : "paused"} in ${store}.`);
    setPicked(null);
  };

  const send = async (target: string) => {
    setSending(true);
    const ok = await catalog.sendToStore(selection, target);
    setSending(false);
    setSheet(null);
    if (ok) setPicked(null);
  };

  const readPrices = async (list: File) => {
    const text = await list.text();
    const known = new Set(products.map((p) => p.id));
    const updates: CsvPriceUpdate[] = [];
    let ignored = 0;
    const rows = parseCsv(text, /^[^\n,]*;/.test(text) ? ";" : ","); // (";" is what an Italian or Portuguese spreadsheet saves)
    const shown = new Map(products.map((p) => [p.id, priceOf(p)]));
    for (const [productId, cell, ...rest] of rows) {
      // `id,12,50` — a decimal comma without quotes is a price cut in two, not €12
      const price = cell && !rest.some(Boolean) ? withCurrency(cell) : cell && rest.some(Boolean) ? "?" : "";
      // the header row, blank cells and ids that are not in the catalogue are skipped — saving a
      // price override for "product_id" would only leave a junk row behind
      if (!productId || !price || !known.has(productId)) { if (productId && productId !== "product_id") ignored++; continue; }
      if (!isValidPrice(price)) { ignored++; continue; }
      if (price === shown.get(productId)) continue; // unchanged: do not freeze the catalogue price as an override
      if (updates.some((u) => u.productId === productId)) { ignored++; continue; }
      updates.push({ productId, newPrice: price });
    }
    if (updates.length === 0) {
      toast.error(rows.length > 0 && ignored === 0 ? "No price in the file differs from the current ones." : `No valid prices found in the file.${ignored ? ` ${ignored} line${ignored === 1 ? "" : "s"} ignored.` : ""}`);
      return;
    }
    setPrices({ updates, ignored, error: null });
    setSheet("prices");
  };

  const applyPrices = async () => {
    setWorking(true);
    const left: CsvPriceUpdate[] = [];
    for (const u of prices.updates) if (!await catalog.savePriceOverride(u.productId, u.newPrice)) left.push(u);
    setWorking(false);
    const n = prices.updates.length;
    if (left.length) return setPrices({ updates: left, ignored: 0, error: `${left.length} of ${n} prices were NOT saved. They are the ones below.` });
    toast.success(`${n} price${n > 1 ? "s" : ""} saved for ${store}.`);
    setSheet(null);
  };

  const downloadPrices = () => {
    // a price such as "€64,00" contains a comma: every cell is quoted (and defused) by toCsv, and
    // parseCsv reads them back — the old template split "€64,00" in two and re-imported "€64"
    downloadTextFile("product-prices.csv", toCsv([["product_id", "price"], ...products.map((p) => [p.id, priceOf(p)])]));
  };

  const refresh = async () => { if (await catalog.refetch()) toast.info("Products refreshed."); };
  const closePanel = () => { setOpenId(null); document.querySelector<HTMLElement>(`[data-product="${openId}"] .s-open`)?.focus({ preventScroll: true }); };
  useManagerKeybindings({
    onRefresh: refresh,
    onEscape: () => { if (intent) setIntent(null); else if (picked) setPicked(null); else if (openId) closePanel(); },
  });

  const word = search.trim().toLowerCase();
  const visible = products.filter((p) => p.name.toLowerCase().includes(word) && (!topic || p.tags.includes(topic)));
  const wasOn = (id: string) => placed.settings[id] !== false;
  const groups = [
    { word: "In the quiz", rows: visible.filter((p) => !hiddenEverywhere.has(p.id) && wasOn(p.id)), count: (id: string) => isOn(id) },
    { word: "Paused", rows: visible.filter((p) => !hiddenEverywhere.has(p.id) && !wasOn(p.id)), count: (id: string) => !isOn(id) },
    { word: "Hidden in all stores", rows: visible.filter((p) => hiddenEverywhere.has(p.id)), count: () => true },
  ].filter((g) => g.rows.length > 0);
  const active = products.filter((p) => isOn(p.id) && !hiddenEverywhere.has(p.id)).length;
  const topics = [...new Set(products.flatMap((p) => p.tags))].sort();
  // A bulk action touches what is ticked AND on screen: a product that a search has hidden is not changed behind the manager's back.
  const selection = visible.filter((p) => picked?.has(p.id)).map((p) => p.id);
  const all = visible.length > 0 && selection.length === visible.length;
  const many = `${selection.length} product${selection.length > 1 ? "s" : ""}`;

  const ready = !loading && !catalog.loadError;
  const open = ready ? products.find((p) => p.id === openId) : undefined;
  const asking = products.find((p) => p.id === faqId);
  useEffect(() => { if (wide && openId) aside.current?.focus({ preventScroll: true }); }, [wide, openId]);

  const panel = open && (() => {
    const faq = faqOverrides[open.id] ?? faqOfProduct(open.faq);
    const asked = ([[faq.q1, faq.a1], [faq.q2, faq.a2], [faq.q3, faq.a3]] as const).filter(([q]) => q.trim());
    const ownVideo = open.videoUrl && open.videoUrl !== "#" ? open.videoUrl : "";
    return (
      <ProductPanel key={`${storeId}-${open.id}`} product={open} storeName={store} on={isOn(open.id)} hiddenEverywhere={hiddenEverywhere.has(open.id)} saving={savingId === open.id} onToggle={() => toggle(open.id)}
        updatedAt={updatedAtMap[open.id]} price={priceField(open)} ownPrice={!!priceOverrides[open.id]} onBackToPrice={() => catalog.savePriceOverride(open.id, "")}
        discount={discountOverrides[open.id] ?? 5} onDiscount={(v) => catalog.saveDiscount(open.id, v)}
        image={{ shown: imageOverrides[open.id] || (open.image === "/products/placeholder.png" ? "" : open.image), own: !!imageOverrides[open.id], uploading: catalog.uploadingImageId === open.id, busy: catalog.uploadingImageId !== null, canUpload: !locked, onUpload: (f) => void catalog.uploadProductImage(open.id, f), onRemove: () => catalog.removeProductImage(open.id) }}
        video={{ url: videoOverrides[open.id] ?? ownVideo, own: !!videoOverrides[open.id], error: catalog.videoError, onStart: () => catalog.setVideoError(null), onSave: (url) => catalog.saveVideoUrl(open.id, url) }}
        faq={{ asked: asked.length, unanswered: asked.filter(([, a]) => !a.trim()).length, onOpen: () => setFaqId(open.id) }}
        onEditEverywhere={locked ? undefined : () => setForm({ product: fromCatalogue(open) })} />
    );
  })();

  return (
    <>
      <div className="s-top"><div>{title}
        <p className="s-sub">{ready && products.length > 0 ? <><b className="s-strong">{active} of {products.length}</b> are in the quiz. Sold out? Switch it off.</> : " "}</p></div></div>

      {saveError && <Warn title="Nothing was saved">{saveError}</Warn>}
      {ready && products.length > 0 && active === 0 && (
        <Warn title="No product is active in this store.">The kiosk cannot recommend nothing: until you reactivate at least one, it recommends among the paused ones.</Warn>
      )}

      {products.length > 0 && <div className="s-tools">
        <Search value={search} onChange={setSearch} placeholder="Search products" />
        <Pick aria-label="Topic" className="s-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">All topics</option>{topics.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
        </Pick>
        <span className="s-sp" />
        <button type="button" className="s-btn is-quiet" onClick={() => { setPicked(picked ? null : new Set()); setIntent(null); setOpenId(null); }}>{picked ? "Cancel" : "Select"}</button>
        <Menu label="More about these products" className="s-icon" word={<Ellipsis aria-hidden />} align="end">
          <MenuItem onSelect={refresh}>Refresh</MenuItem>
          <hr />
          <MenuItem onSelect={downloadPrices}>Download the price list</MenuItem>
          <MenuItem hint="You see what changes before it is saved" onSelect={() => file.current?.click()}>Upload a price list</MenuItem>
          {!locked && <><hr /><MenuItem hint="In every store" onSelect={() => setForm({ product: null })}>Add a product</MenuItem></>}
        </Menu>
        <input ref={file} type="file" accept=".csv,text/csv" className="hidden" aria-label="Price list file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readPrices(f); e.target.value = ""; }} />
      </div>}

      {loading ? <Bones label="Loading products" />
        : catalog.loadError ? <Warn title={`The products of ${store} could not be loaded`} action={<button type="button" className="s-btn is-quiet" onClick={refresh}>Try again</button>}>Check the connection.</Warn>
        : products.length === 0 ? <div className="s-group"><None title="The catalogue is empty" art action={!locked && <button type="button" className="s-btn is-main" onClick={() => setForm({ product: null })}>New product</button>}>Without products the kiosk has nothing to suggest.</None></div>
        : visible.length === 0 ? <div className="s-group"><None title="No product found" action={<button type="button" className="s-btn is-quiet" onClick={() => { setSearch(""); setTopic(""); }}>Show all</button>}>{[word && `called “${search.trim()}”`, topic && `about ${topic}`].filter(Boolean).join(", ")}</None></div>
        : groups.map((g, i) => (
          <section key={g.word} className="s-block is-list" aria-label={g.word}>
            <div className="s-colhead"><h2>{g.word} <span>{g.rows.filter((p) => g.count(p.id)).length}</span></h2>{i === 0 && <><span className="s-disc">Code discount</span><span className="s-cost" style={picked ? { paddingRight: 0 } : undefined}>Price</span>{!picked && <><span className="s-noswitch" /><i /></>}</>}</div>
            <div className="s-group">
              {g.rows.map((p) => (
                <ProductRow key={p.id} id={p.id} name={p.name} image={imageOverrides[p.id] || p.image} topics={p.tags} on={isOn(p.id) && !hiddenEverywhere.has(p.id)}
                  switchLabel={`in the quiz of ${store}`} saving={savingId === p.id} onToggle={hiddenEverywhere.has(p.id) ? undefined : () => toggle(p.id)}
                  notes={[!isOn(p.id) && "Paused", priceOverrides[p.id] && `${store} price`].filter((n): n is string => !!n)}
                  price={picked ? priceOf(p) : priceField(p)} discount={discountOverrides[p.id] ?? 5} open={openId === p.id} picking={!!picked} picked={picked?.has(p.id)}
                  onOpen={() => (picked ? (setPicked((prev) => { const next = new Set(prev); if (!next.delete(p.id)) next.add(p.id); return next; }), setIntent(null)) : setOpenId(p.id))} />
              ))}
            </div>
          </section>
        ))}

      {panel && (wide
        ? <aside ref={aside} className="s-aside" aria-label={`${nameOf(open!.id)} in ${store}`} tabIndex={-1}><header><h2>{store}</h2><button type="button" className="s-btn is-quiet" onClick={closePanel}>Done</button></header><div>{panel}</div></aside>
        : <Sheet title={store} onClose={closePanel}>{panel}</Sheet>)}

      {picked && ready && (
        <div className="s-savebar" role="region" aria-label="Selected products">{intent
          ? <div role="alert"><p className="s-strong">{intent === "pause" ? "Pause" : "Activate"} {many} in {store}?</p>
              <button type="button" className="s-btn is-quiet" disabled={working} onClick={() => setIntent(null)}>Cancel</button>
              <button type="button" className="s-btn is-main" disabled={working} onClick={applyIntent}>{working ? "Saving…" : `${intent === "pause" ? "Pause" : "Activate"} ${selection.length}`}</button></div>
          : <div><p className="s-strong">{selection.length ? `${selection.length} selected` : "Touch the products to select"}</p>
              <button type="button" className="s-btn is-quiet" onClick={() => setPicked(new Set(all ? [] : visible.map((p) => p.id)))}>{all ? "Select none" : `Select all ${visible.length}`}</button>
              <span className="s-break" />
              <button type="button" className="s-btn" disabled={!selection.length} onClick={() => setIntent("activate")}>Activate</button>
              <button type="button" className="s-btn" disabled={!selection.length} onClick={() => setIntent("pause")}>Pause</button>
              {!locked && <button type="button" className="s-btn" disabled={!selection.length} onClick={() => setSheet("send")}>Send to a store…</button>}</div>}
        </div>
      )}

      {asking && <FaqSheet key={asking.id} productName={nameOf(asking.id)} storeName={store} initial={faqOverrides[asking.id] ?? faqOfProduct(asking.faq)} own={!!faqOverrides[asking.id]} onSave={(faq) => saveFaq(asking.id, faq)} onClose={() => setFaqId(null)} />}
      {form && <ProductForm product={form.product} onClose={() => setForm(null)} onDone={catalog.refetch} />}
      {sheet === "send" && <SendToStoreSheet sourceStoreId={storeId} selectionCount={selection.length} sending={sending} onSend={send} onClose={() => setSheet(null)} />}
      {sheet === "prices" && <PriceListSheet storeName={store} preview={prices.updates} ignored={prices.ignored} error={prices.error} saving={working} now={new Map(products.map((p) => [p.id, { name: nameOf(p.id), price: priceOf(p) }]))} onApply={applyPrices} onClose={() => setSheet(null)} />}
      {undo.entry && <UndoSnackbar text={`${nameOf(undo.entry.productId)} ${undo.entry.restoredValue ? "is paused" : "is in the quiz again"} in ${store}`} onUndo={undo.trigger} />}
    </>
  );
};
