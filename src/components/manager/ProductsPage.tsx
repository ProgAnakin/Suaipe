import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { STORES, getStoreById } from "@/data/stores";
import { Menu, MenuItem } from "@/components/staff/Layer";
import { AllProducts } from "./AllProducts";
import { StoreProducts } from "./StoreProducts";
import type { useProductCatalog } from "./useProductCatalog";

interface ProductsPageProps {
  storeId: string;
  locked: boolean;
  onStore: (id: string) => void;
  catalog: ReturnType<typeof useProductCatalog>;
}

/** The title says which products these are, and changes it. "All stores" is never remembered: a change there reaches everybody. */
export const ProductsPage = ({ storeId, locked, onStore, catalog }: ProductsPageProps) => {
  const [everywhere, setEverywhere] = useState(false);
  const word = everywhere ? "all stores" : getStoreById(storeId)?.shortName ?? storeId;
  const title = (
    <h1 className="s-title">Products in {locked ? word : (
      <Menu label={`${word}: choose the store`} className="s-pickword" word={<>{word}<ChevronDown aria-hidden /></>}>
        {STORES.map((s) => <MenuItem key={s.id} on={!everywhere && s.id === storeId} onSelect={() => { if (everywhere) void catalog.refetch(); setEverywhere(false); onStore(s.id); }}>{s.shortName}</MenuItem>)}
        <hr />
        <MenuItem on={everywhere} hint="A change here reaches every store" onSelect={() => setEverywhere(true)}>All stores</MenuItem>
      </Menu>
    )}</h1>
  );
  return everywhere ? <AllProducts title={title} /> : <StoreProducts storeId={storeId} locked={locked} title={title} catalog={catalog} />;
};
