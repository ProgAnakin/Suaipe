import { Sheet } from "@/components/staff/Layer";

export interface CsvPriceUpdate {
  productId: string;
  newPrice: string;
}

interface PriceListSheetProps {
  storeName: string;
  preview: CsvPriceUpdate[];
  /** lines of the file that cannot be used */
  ignored: number;
  /** product → its name and the price it has now */
  now: Map<string, { name: string; price: string }>;
  error: string | null;
  saving: boolean;
  onApply: () => void;
  onClose: () => void;
}

/** What a price list would change, before it changes it. */
export const PriceListSheet = ({ storeName, preview, ignored, now, error, saving, onApply, onClose }: PriceListSheetProps) => (
  <Sheet title={`Prices for ${storeName}`} onClose={() => { if (!saving) onClose(); }}
    action={<button type="button" className="s-btn is-main" onClick={onApply} disabled={saving}>{saving ? "Saving…" : `Save ${preview.length}`}</button>}>
    {error && <p role="alert" className="s-help is-bad">{error}</p>}
    <p className="s-sub">Only these prices change.{ignored > 0 && ` ${ignored} line${ignored === 1 ? "" : "s"} ignored: unknown or repeated product id, or no valid price.`}</p>
    <ul className="s-plain">
      {preview.map(({ productId, newPrice }) => (
        <li key={productId} className="s-row"><span className="s-main s-strong">{now.get(productId)?.name ?? productId}</span><span className="s-sub">{now.get(productId)?.price ?? "none"}</span><span aria-label="becomes">→</span><span className="s-strong">{newPrice}</span></li>
      ))}
    </ul>
  </Sheet>
);
