import type { ReactNode } from "react";
import { Check, Pic, Right, Switch } from "@/components/staff/parts";
import { splitProductName } from "@/lib/productText";

export interface ProductRowProps {
  id: string;
  name: string;
  image: string | null;
  topics: string[];
  /** Switched on: in the quiz of the store, or shown in all stores. */
  on: boolean;
  switchLabel: string;
  saving: boolean;
  onToggle?: () => void;
  /** What is not as usual, in words ("Paused", "Lisboa price"). */
  notes?: string[];
  price: ReactNode;
  discount?: number;
  open: boolean;
  onOpen: () => void;
  /** Choosing several: the row ticks instead of opening. */
  picking?: boolean;
  picked?: boolean;
}

/** Picture, name, price, switch: the rest waits in the panel. */
export const ProductRow = ({ id, name, image, topics, on, switchLabel, saving, onToggle, notes = [], price, discount, open, onOpen, picking, picked }: ProductRowProps) => {
  const { title, kind } = splitProductName(name);
  return (
    <div className={`s-row s-prod ${on ? "" : "is-off"} ${(picking ? picked : open) ? "is-on" : ""}`} data-product={id}>
      {picking && <Check on={!!picked} onChange={onOpen} label={`Select ${title}`} />}
      <button type="button" className="s-open" onClick={onOpen} tabIndex={picking ? -1 : undefined} aria-expanded={picking ? undefined : open}>
        <Pic src={image} />
        <span className="s-main"><span className="s-strong">{title}</span><span className="s-sub">{notes.map((n, i) => <span key={n}>{i > 0 && <i>·</i>}<b className="s-strong">{n}</b></span>)}{notes.length > 0 && kind && <i className="s-only-wide">·</i>}<span className="s-only-wide">{kind}</span></span></span>
      </button>
      <span className="s-topics s-sub">{topics.join(", ")}</span>
      {discount !== undefined && <span className="s-disc s-sub">{discount}%</span>}
      <span className="s-cost">{picking ? <span className="s-strong">{price}</span> : price}</span>
      {!picking && (onToggle ? <Switch on={on} onChange={onToggle} disabled={saving} label={`${title}: ${switchLabel}`} /> : <span className="s-noswitch" />)}
      {!picking && <Right className="s-go" aria-hidden />}
    </div>
  );
};
