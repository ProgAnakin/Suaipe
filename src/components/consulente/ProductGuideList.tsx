import { useMemo, useState } from "react";
import { None, Pic, Search } from "@/components/staff/parts";
import { splitProductName } from "@/lib/productText";
import type { ProductGuide } from "./types";

interface ProductGuideListProps {
  guides: ProductGuide[];
  images: Record<string, string>;
  onSelect: (productId: string) => void;
}

/** A shelf: whoever sells knows the product by its picture. */
export const ProductGuideList = ({ guides, images, onSelect }: ProductGuideListProps) => {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? guides.filter((g) => g.product_name.toLowerCase().includes(q)) : guides;
  }, [guides, query]);

  if (guides.length === 0) return <div className="s-group"><None art title="No guides yet">Your manager has not written any.</None></div>;
  return (
    <>
      {guides.length > 5 && <div className="s-tools"><Search value={query} onChange={setQuery} placeholder="Search a product" /></div>}
      {filtered.length === 0
        ? <div className="s-group"><None title={`No product matches "${query}"`} /></div>
        : <ul className="s-shelf">{filtered.map((g) => {
            const { title, kind } = splitProductName(g.product_name);
            return <li key={g.product_id}><button type="button" onClick={() => onSelect(g.product_id)}><span className="s-shot"><Pic src={images[g.product_id]} /></span><span className="s-main"><span className="s-strong">{title}</span><span className="s-sub">{kind}</span></span></button></li>;
          })}</ul>}
    </>
  );
};
