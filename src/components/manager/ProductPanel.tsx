import { useRef, useState, type ReactNode } from "react";
import type { Product } from "@/data/products";
import { Field, Input, Pic, Right, Seg, Switch, Warn } from "@/components/staff/parts";
import { splitProductName } from "@/lib/productText";
import { youtubeId } from "@/lib/validators";
import { DISCOUNT_OPTIONS, formatUpdatedAt, type DiscountOption } from "./managerDashboardUtils";

export interface ProductPanelProps {
  product: Product;
  storeName: string;
  on: boolean;
  hiddenEverywhere: boolean;
  saving: boolean;
  onToggle: () => void;
  updatedAt?: string;
  /** the field of the price, the same as in the row */
  price: ReactNode;
  ownPrice: boolean;
  onBackToPrice: () => Promise<boolean>;
  discount: number;
  onDiscount: (value: DiscountOption) => Promise<unknown>;
  image: { shown: string; own: boolean; uploading: boolean; busy: boolean; canUpload: boolean; onUpload: (file: File) => void; onRemove: () => Promise<unknown> };
  video: { url: string; own: boolean; error: string | null; onStart: () => void; onSave: (url: string) => Promise<boolean> };
  faq: { asked: number; unanswered: number; onOpen: () => void };
  /** name, text and topics belong to every store: only a manager may go there */
  onEditEverywhere?: () => void;
}

/** Everything about one product in one store. Each thing saves by itself, at once. */
export const ProductPanel = ({ product, storeName, on, hiddenEverywhere, saving, onToggle, updatedAt, price, ownPrice, onBackToPrice, discount, onDiscount, image, video, faq, onEditEverywhere }: ProductPanelProps) => {
  const { title, kind } = splitProductName(product.name);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const back = (go: () => Promise<unknown>) => async () => { setBusy(true); await go(); setBusy(false); };
  const only = (what: string, go: () => Promise<unknown>) => <p className="s-only s-sub">Only in {storeName}. <button type="button" disabled={busy} onClick={back(go)}>{what}</button></p>;

  return (
    <div className="s-product" data-panel={product.id}>
      <div className="s-photo">
        <Pic src={image.shown} />
        {image.canUpload && (
          <button type="button" className="s-btn" disabled={image.busy} onClick={() => file.current?.click()}>{image.uploading ? "Uploading…" : "Change photo"}</button>
        )}
        {image.canUpload && <input ref={file} type="file" accept="image/*" className="hidden" disabled={image.busy} aria-label={`Photo of ${title} in ${storeName}`}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) image.onUpload(f); e.target.value = ""; }} />}
      </div>
      {image.own && only("Back to the catalogue's photo", image.onRemove)}
      <h2 className="s-head">{title}</h2>
      {kind && <p className="s-sub">{kind}</p>}
      {hiddenEverywhere && <div className="mt-3"><Warn wait title="Hidden in all stores">A manager has hidden it everywhere: no kiosk suggests it, whatever is chosen here.</Warn></div>}
      <div className="s-props">
        <div className="s-prop"><span className="s-main"><span className="s-strong">In the quiz</span><span className="s-sub">{saving ? "Saving…" : on ? "The kiosk may suggest it" : "Paused: the kiosk does not suggest it"}</span></span>
          <Switch on={on} onChange={onToggle} disabled={saving} label={`${title}: in the quiz of ${storeName}`} /></div>
        <div className="s-prop is-price"><span className="s-main"><span className="s-strong">Price</span>{!ownPrice && <span className="s-sub">As in the catalogue</span>}</span>{price}{ownPrice && only(`Back to ${product.price}`, onBackToPrice)}</div>
        <div className="s-prop"><span className="s-main"><span className="s-strong">Code discount</span></span>
          <Seg label="Code discount" value={discount} onChange={(v) => void onDiscount(v as DiscountOption)} options={DISCOUNT_OPTIONS.map((v) => ({ value: v as number, word: `${v}%` }))} /></div>
        <Video {...video} storeName={storeName} only={only} />
        <button type="button" className="s-prop" onClick={faq.onOpen}>
          <span className="s-main"><span className="s-strong">Questions in the e-mail</span>{faq.unanswered > 0 && <span className="s-state is-wait">{faq.unanswered} without an answer</span>}</span>
          <span className="s-sub">{faq.asked || "None"}</span><Right className="s-go" aria-hidden />
        </button>
      </div>
      <p className="s-sub mt-4">{product.tags.length > 0 && <span className="capitalize">{product.tags.join(", ")}</span>}{updatedAt && <><br />Changed {formatUpdatedAt(updatedAt)}</>}</p>
      {onEditEverywhere && <button type="button" className="s-btn is-quiet mt-1" style={{ marginLeft: -10 }} onClick={onEditEverywhere}>Edit name, text and topics</button>}
    </div>
  );
};

const Video = ({ url, own, error, onStart, onSave, only }: ProductPanelProps["video"] & { storeName: string; only: (what: string, go: () => Promise<unknown>) => ReactNode }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (draft === null) return (
    <>
      <button type="button" className="s-prop" onClick={() => { onStart(); setDraft(url); }}>
        <span className="s-main s-strong">Video</span><span className="s-sub">{!url ? "None" : youtubeId(url) ? "YouTube" : "Vimeo"}</span><Right className="s-go" aria-hidden />
      </button>
      {own && only("Back to the catalogue's video", () => onSave(""))}
    </>
  );
  const save = async () => { setBusy(true); const ok = await onSave(draft); setBusy(false); if (ok) setDraft(null); };
  return (
    <div className="s-prop is-open">
      <Field label="Video" error={error} help="The address of a YouTube or Vimeo video. Empty: the catalogue's.">
        {(p) => <Input {...p} autoFocus inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://youtube.com/watch?v=…" value={draft} onChange={(e) => { setDraft(e.target.value); if (error) onStart(); }}
          onKeyDown={(e) => { if (e.key === "Enter") void save(); if (e.key === "Escape") { e.stopPropagation(); setDraft(null); } }} />}
      </Field>
      <div className="s-actions"><button type="button" className="s-btn is-main" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save video"}</button><button type="button" className="s-btn is-quiet" onClick={() => setDraft(null)}>Cancel</button></div>
    </div>
  );
};
