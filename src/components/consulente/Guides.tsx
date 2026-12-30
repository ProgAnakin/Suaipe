import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { products as coreProducts } from "@/data/products";
import { supabase } from "@/integrations/supabase/client";
import { Bones, Warn } from "@/components/staff/parts";
import type { GuideLang, ProductGuide } from "./types";
import { ProductGuideDetail } from "./ProductGuideDetail";
import { ProductGuideList } from "./ProductGuideList";

/** The guides as a consultant reads them: the list inside the page's frame, one guide on a page of its own. */
export const Guides = ({ frame }: { frame: (list: ReactNode) => ReactNode }) => {
  const [guides, setGuides] = useState<ProductGuide[]>([]);
  // product_id → what the catalogue says today: the text customers read, and the photo
  const [catalogue, setCatalogue] = useState<{ words: Record<string, string>; images: Record<string, string> }>({ words: {}, images: {} });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lang, setLang] = useState<GuideLang>("it");
  const scroll = useRef(0);

  const fetchGuides = useCallback(async () => {
    setLoading(true);
    const [guidesRes, customRes] = await Promise.all([
      supabase.from("product_guides").select("*").order("product_name", { ascending: true }),
      supabase.from("custom_products").select("id, name, description, image_url"),
    ]);

    setLoadError(!!guidesRes.error);
    if (guidesRes.error) { setLoading(false); return; }

    const words: Record<string, string> = {}, images: Record<string, string> = {}, names: Record<string, string> = {};
    for (const p of coreProducts) { words[p.id] = p.description; names[p.id] = p.name; images[p.id] = p.image; }
    for (const c of customRes.data ?? []) { words[c.id] = c.description ?? ""; names[c.id] = c.name; images[c.id] = c.image_url ?? ""; }
    setCatalogue({ words, images });

    // The name comes from the live catalogue: a rename in /manager shows here without saving the guide again.
    setGuides(((guidesRes.data ?? []) as ProductGuide[]).map((g) => ({ ...g, product_name: names[g.product_id] ?? g.product_name })));
    setLoading(false);
  }, []);

  useEffect(() => { fetchGuides(); }, [fetchGuides]);
  useEffect(() => { window.scrollTo(0, selectedId ? 0 : scroll.current); }, [selectedId]);

  const selected = guides.find((g) => g.product_id === selectedId);
  if (selected) return (
    <ProductGuideDetail guide={selected} lang={lang} onLang={setLang} image={catalogue.images[selected.product_id] ?? ""} customerDescription={catalogue.words[selected.product_id] ?? ""} onBack={() => setSelectedId(null)} />
  );
  return frame(
    <>
      <div className="s-top"><div><h1 className="s-title">Guides</h1><p className="s-sub">What to say about each product.</p></div></div>
      {loading ? <Bones label="Loading guides" />
        : loadError ? <Warn title="The guides could not be loaded" action={<button type="button" className="s-btn is-quiet" onClick={fetchGuides}>Try again</button>}>Check the connection.</Warn>
        : <ProductGuideList guides={guides} images={catalogue.images} onSelect={(id) => { scroll.current = window.scrollY; setSelectedId(id); }} />}
    </>,
  );
};
