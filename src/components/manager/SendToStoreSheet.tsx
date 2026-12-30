import { useState } from "react";
import { STORES, getStoreById } from "@/data/stores";
import { Sheet } from "@/components/staff/Layer";
import { Choices } from "@/components/staff/parts";

interface SendToStoreSheetProps {
  sourceStoreId: string;
  selectionCount: number;
  sending: boolean;
  onSend: (targetStoreId: string) => void;
  onClose: () => void;
}

export const SendToStoreSheet = ({ sourceStoreId, selectionCount: n, sending, onSend, onClose }: SendToStoreSheetProps) => {
  const [target, setTarget] = useState<string | null>(null);
  const it = n > 1 ? "them" : "it";
  return (
    <Sheet title="Send to a store" onClose={() => { if (!sending) onClose(); }} short
      action={<button type="button" className="s-btn is-main" disabled={!target || sending} onClick={() => target && onSend(target)}>{sending ? "Sending…" : "Send"}</button>}>
      <p>{n} product{n > 1 ? "s" : ""} from {getStoreById(sourceStoreId)?.shortName ?? sourceStoreId}. The other store gets {it} switched on.</p>
      <Choices label="To which store?" value={target} onChange={setTarget} options={STORES.filter((s) => s.id !== sourceStoreId).map((s) => ({ value: s.id, word: s.shortName }))} />
      <p className="s-sub">The price, photo, video, discount and questions changed here <b className="s-strong">replace</b> that store's own. What was not changed here stays there as it is.</p>
    </Sheet>
  );
};
