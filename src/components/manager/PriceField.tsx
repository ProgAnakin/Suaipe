import { useRef, useState } from "react";
import { X } from "lucide-react";

interface PriceFieldProps {
  /** of which product, for a screen reader */
  name: string;
  price: string;
  error: string | null;
  onStart: () => void;
  /** false = not saved: the field stays open with what was typed */
  onSave: (price: string) => Promise<boolean>;
}

/** The price is a button; touched, it becomes a field with its own Save. The same in the row and in the panel. */
export const PriceField = ({ name, price, error, onStart, onSave }: PriceFieldProps) => {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => { setDraft(null); requestAnimationFrame(() => button.current?.focus({ preventScroll: true })); };
  const save = async () => {
    if (draft === null || busy) return;
    if (draft.trim() === price) return close();
    setBusy(true);
    const ok = await onSave(draft);
    setBusy(false);
    if (ok) close();
  };
  if (draft === null) return <button ref={button} type="button" className="s-value" aria-label={`Price of ${name}: ${price}`} onClick={() => { onStart(); setDraft(price); }}>{price}</button>;
  return (
    <div className="s-price">
      <input autoFocus inputMode="decimal" className="s-in" aria-label={`New price of ${name}`} aria-invalid={error ? true : undefined} placeholder="€0,00" value={draft}
        onFocus={(e) => e.target.select()} onChange={(e) => { setDraft(e.target.value); if (error) onStart(); }}
        onKeyDown={(e) => { if (e.key === "Enter") void save(); if (e.key === "Escape") { e.stopPropagation(); close(); } }} />
      <button type="button" className="s-btn is-main" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      <button type="button" className="s-icon" aria-label="Cancel" onClick={close}><X aria-hidden /></button>
      {error && <p role="alert" className="s-help is-bad">{error}</p>}
    </div>
  );
};
