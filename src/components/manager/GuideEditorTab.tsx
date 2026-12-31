import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Area, Bones, Field, Input, Left, None, Pic, Right, Search, Warn } from "@/components/staff/parts";
import { useAsk } from "@/components/staff/useAsk";
import { useLeaveSheet } from "@/components/staff/unsaved";
import { LangSeg } from "@/components/consulente/LangSeg";
import type { GuideLang } from "@/components/consulente/types";
import { products as coreProducts } from "@/data/products";
import { supabase } from "@/integrations/supabase/client";
import { splitProductName } from "@/lib/productText";

// /manager → Guides: the manager writes what consultants read at /consulente. One row per product in the
// product_guides table; Italian is primary, English is optional.

interface GuideForm {
  description_it: string;    description_en: string;
  insight_1_it: string;      insight_1_en: string;
  insight_2_it: string;      insight_2_en: string;
  manager_advice_it: string; manager_advice_en: string;
  // Single YouTube link — not language-specific.
  video_url: string;
}

interface ProductRef {
  id: string;
  name: string;
  image: string;
  /** a guide exists, but its product is no longer in the catalog */
  gone?: boolean;
}

const EMPTY_FORM: GuideForm = {
  description_it: "",    description_en: "",
  insight_1_it: "",      insight_1_en: "",
  insight_2_it: "",      insight_2_en: "",
  manager_advice_it: "", manager_advice_en: "",
  video_url: "",
};
const COLUMNS = Object.keys(EMPTY_FORM) as (keyof GuideForm)[];

// Coalesce — keep only string values so a NULL column can never turn a textarea into an uncontrolled input.
const toForm = (row: object | null): GuideForm => {
  const form = { ...EMPTY_FORM };
  for (const k of COLUMNS) { const v = (row as Record<string, unknown> | null)?.[k]; if (typeof v === "string") form[k] = v; }
  return form;
};
const hasEnglish = (f: GuideForm) => COLUMNS.some((k) => k.endsWith("_en") && f[k].trim());

export function GuideEditorTab() {
  const [catalogue, setCatalogue] = useState<ProductRef[]>([]);
  /** product_id → the guide, for every product that has one */
  const [written, setWritten] = useState<Record<string, { name: string; english: boolean }>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<{ product: ProductRef; form: GuideForm; stored: boolean } | null>(null);
  const [opening, setOpening] = useState("");
  const wanted = useRef(""), scroll = useRef(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [products, guides] = await Promise.all([
      supabase.from("custom_products").select("id, name, image_url, status"),
      supabase.from("product_guides").select(`product_id, product_name, ${COLUMNS.join(", ")}` as "*"),
    ]);
    setLoadError(!!(products.error || guides.error));
    if (products.error || guides.error) { setLoading(false); return; }
    const all = products.data ?? [];
    // the bundled catalogue only speaks when the database has none, as on the kiosk
    const live: ProductRef[] = all.length ? all.filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.name, image: p.image_url ?? "" })) : coreProducts.map((p) => ({ id: p.id, name: p.name, image: p.image }));
    const known = new Set(live.map((p) => p.id));
    // A guide that outlived its product is listed too, so that it can be read again or deleted.
    const gone = (guides.data ?? []).filter((g) => !known.has(g.product_id)).map((g) => {
      const old = all.find((p) => p.id === g.product_id);
      return { id: g.product_id, name: old?.name ?? (g.product_name || g.product_id), image: old?.image_url ?? "", gone: true };
    });
    setCatalogue([...live, ...gone].sort((a, b) => a.name.localeCompare(b.name)));
    setWritten(Object.fromEntries((guides.data ?? []).map((g) => [g.product_id, { name: g.product_name, english: hasEnglish(toForm(g)) }])));
    setLoading(false);
  }, []);
  useEffect(() => { void fetchData(); }, [fetchData]);
  const openId = open?.product.id;
  useEffect(() => { window.scrollTo(0, openId ? 0 : scroll.current); }, [openId]);

  /** Always the text of this moment: a colleague may have changed it since the list was read. */
  const openGuide = async (product: ProductRef) => {
    wanted.current = product.id;
    setOpening(product.id);
    const { data, error } = await supabase.from("product_guides").select(COLUMNS.join(", ")).eq("product_id", product.id).maybeSingle();
    if (wanted.current !== product.id) return; // another guide was opened meanwhile
    setOpening("");
    if (error) return void toast.error("The guide could not be loaded. Try again."); // an empty form would be saved over the guide
    scroll.current = window.scrollY;
    setOpen({ product, form: toForm(data), stored: !!data });
  };

  if (open) return (
    <GuideEditor key={open.product.id} product={open.product} start={open.form} stored={open.stored} onBack={() => setOpen(null)}
      onSaved={(form) => setWritten((prev) => ({ ...prev, [open.product.id]: { name: open.product.name, english: hasEnglish(form) } }))}
      onDeleted={() => {
        setWritten(({ [open.product.id]: _, ...rest }) => rest);
        if (open.product.gone) setCatalogue((prev) => prev.filter((p) => p.id !== open.product.id));
        setOpen(null);
      }} />
  );

  const q = query.trim().toLowerCase();
  const shown = catalogue.filter((p) => p.name.toLowerCase().includes(q));
  const groups = [
    { word: "To write", list: shown.filter((p) => !p.gone && !written[p.id]) },
    { word: "Written", list: shown.filter((p) => !p.gone && written[p.id]) },
    { word: "Product no longer in the catalogue", list: shown.filter((p) => p.gone) },
  ].filter((g) => g.list.length > 0);

  return (
    <>
      <div className="s-top"><div><h1 className="s-title">Guides</h1><p className="s-sub">What consultants say about each product, in Italian or English.</p></div></div>
      {loadError ? <Warn title="The guides could not be loaded" action={<button type="button" className="s-btn is-quiet" onClick={fetchData}>Try again</button>}>Check the connection.</Warn>
        : loading ? <Bones rows={8} label="Loading guides" />
        : <>
            {catalogue.length > 5 && <div className="s-tools"><Search value={query} onChange={setQuery} placeholder="Search a product" /></div>}
            {groups.length === 0 && <div className="s-group"><None title={q ? `No product matches "${query}"` : "No products yet"} /></div>}
            {groups.map((g) => (
              <section key={g.word} aria-label={g.word} className="s-block is-list">
                <div className="s-colhead"><h2>{g.word} <span>{g.list.length}</span></h2></div>
                <div className="s-group">
                  {g.list.map((p) => {
                    const { title, kind } = splitProductName(p.name), guide = written[p.id];
                    return (
                      <button key={p.id} type="button" className="s-row s-prod" onClick={() => openGuide(p)} disabled={opening === p.id}>
                        <Pic src={p.image} />
                        <span className="s-main"><span className="s-strong">{title}</span><span className="s-sub">{kind}{guide && !guide.english && <>{kind && <i>·</i>}Only in Italian</>}</span></span>
                        <Right className="s-go" aria-hidden />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </>}
    </>
  );
}

interface GuideEditorProps {
  product: ProductRef;
  start: GuideForm;
  /** there is a guide to delete */
  stored: boolean;
  onBack: () => void;
  onSaved: (form: GuideForm) => void;
  onDeleted: () => void;
}

/** In the order in which a consultant reads: what to say, how, then the rest. One Save writes both languages. */
const GuideEditor = ({ product, start, stored, onBack, onSaved, onDeleted }: GuideEditorProps) => {
  const [base, setBase] = useState(start);
  const [form, setForm] = useState(start);
  const [exists, setExists] = useState(stored);
  const [lang, setLang] = useState<GuideLang>("it");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ at: "video" | "form"; text: string } | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(base);
  const { ask, dialog } = useAsk();
  const { close, dialog: leave } = useLeaveSheet(dirty, onBack);
  const { title, kind } = splitProductName(product.name);
  const set = (values: Partial<GuideForm>) => { setForm((f) => ({ ...f, ...values })); setError(null); };

  const save = async () => {
    const video = form.video_url.trim();
    if (video && !/^https?:\/\//i.test(video)) return setError({ at: "video", text: "The video must be a web address (https://…)." });
    setBusy(true);
    setError(null);
    const { data: userData } = await supabase.auth.getUser();
    const { data, error: failed } = await supabase.from("product_guides").upsert({
      product_id: product.id,
      product_name: product.name,
      ...form,
      updated_at: new Date().toISOString(),
      updated_by: userData.user?.id ?? null,
    }).select("product_id");
    setBusy(false);
    if (failed || !data?.length) return setError({ at: "form", text: `Nothing was saved. ${failed?.message ?? "Your session has ended, or this account may not write guides."}` });
    setBase(form);
    setExists(true);
    onSaved(form);
    toast.success("Guide saved. Consultants see it now.");
  };

  const remove = async () => {
    if (!await ask({ title: `Delete the guide of ${title}?`, text: "Consultants no longer see it, in any store. This cannot be undone.", yes: "Delete", destroy: true })) return;
    setBusy(true);
    const { data: gone, error: failed } = await supabase.from("product_guides").delete().eq("product_id", product.id).select("product_id");
    setBusy(false);
    if (failed || !gone?.length) return setError({ at: "form", text: "The guide was not deleted. Try again." });
    toast.success("Guide deleted.");
    onDeleted();
  };

  type Part = "insight_1" | "insight_2" | "manager_advice" | "description";
  const area = (part: Part, hint: string) => {
    const key = `${part}_${lang}` as const, italian = form[`${part}_it`];
    return { lang, value: form[key], placeholder: lang === "en" && italian.trim() ? `Shown in Italian: ${italian}` : hint, onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }) };
  };

  return (
    <>
      <button type="button" className="s-back" onClick={close}><Left aria-hidden /> Guides</button>
      <div className="s-author">
      <div className="s-about">
        <Pic src={product.image} />
        <div><h1 className="s-title">{title}</h1><p className="s-sub">{product.gone ? "This product is no longer in the catalogue. Its guide is still here." : kind}</p></div>
        <LangSeg lang={lang} onLang={setLang} />
      </div>
      <div className="s-group s-write">
        {error?.at === "form" && !dirty && <p role="alert" className="s-help is-bad pt-5">{error.text}</p>}
        <section><h2 className="s-head">What sells it</h2><p className="s-sub">Two reasons to buy, a sentence each. It is read with a customer waiting.</p>
          <Area aria-label="First reason" {...area("insight_1", "First reason")} /><Area aria-label="Second reason" {...area("insight_2", "Second reason")} /></section>
        <section><h2 className="s-head">Manager's advice</h2><p className="s-sub">What to do: a gesture, a trial, a check.</p><Area aria-label="Manager's advice" {...area("manager_advice", "Let the customer hold it")} /></section>
        <section><h2 className="s-head">About the product</h2><p className="s-sub">What it is, for those who are still learning it.</p><Area aria-label="About the product" rows={3} {...area("description", "What it is and what it does")} /></section>
        <section><Field label={<span className="s-head">Video</span>} help="A YouTube address, the same for both languages. Empty: no video." error={error?.at === "video" ? error.text : null}>
          {(p) => <Input {...p} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://youtube.com/watch?v=…" value={form.video_url} onChange={(e) => set({ video_url: e.target.value })} />}</Field></section>
        {exists && <div className="s-end"><button type="button" className="s-btn is-danger" disabled={busy} onClick={remove}>Delete this guide</button></div>}
      </div>
      </div>
      {dirty && (
        <div className="s-savebar" role="region" aria-label="Changes not saved"><div>
          <p className={error ? "s-help is-bad" : "s-sub"} role={error ? "alert" : undefined}>{error?.text ?? "Not saved yet"}</p>
          <button type="button" className="s-btn is-quiet" disabled={busy} onClick={() => { setForm(base); setError(null); }}>Discard</button>
          <button type="button" className="s-btn is-main" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        </div></div>
      )}
      {dialog}{leave}
    </>
  );
};
