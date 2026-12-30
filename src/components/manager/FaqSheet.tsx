import { useState } from "react";
import { Sheet } from "@/components/staff/Layer";
import { Area, Field, Input } from "@/components/staff/parts";
import { useLeaveSheet } from "@/components/staff/unsaved";
import type { FaqData } from "./managerDashboardUtils";

interface FaqSheetProps {
  productName: string;
  storeName: string;
  initial: FaqData;
  /** the store has questions of its own: they can be given up */
  own: boolean;
  onSave: (data: FaqData) => Promise<void>;
  onClose: () => void;
}

const NONE: FaqData = { q1: "", a1: "", q2: "", a2: "", q3: "", a3: "" };

export const FaqSheet = ({ productName, storeName, initial, own, onSave, onClose }: FaqSheetProps) => {
  const [data, setData] = useState<FaqData>(initial);
  const [saving, setSaving] = useState(false);
  const { close, dialog } = useLeaveSheet(!saving && JSON.stringify(data) !== JSON.stringify(initial), onClose);
  const save = async (values: FaqData) => { setSaving(true); await onSave(values); setSaving(false); };
  const set = (key: keyof FaqData) => (e: { target: { value: string } }) => setData((prev) => ({ ...prev, [key]: e.target.value }));

  return (
    <Sheet title="E-mail questions" onClose={close} action={<button type="button" className="s-btn is-main" onClick={() => save(data)} disabled={saving}>{saving ? "Saving…" : "Save"}</button>}>
      <p className="s-sub">What customers of {storeName} read about {productName}. {own ? "These are only in this store." : "These come from the catalogue: a change here is only for this store."}</p>
      {([1, 2, 3] as const).map((n) => (
        <div key={n} className="grid gap-3">
          <Field label={`Question ${n}`}>{(p) => <Input {...p} value={data[`q${n}`]} onChange={set(`q${n}`)} />}</Field>
          <Field label={`Answer ${n}`}>{(p) => <Area {...p} rows={2} value={data[`a${n}`]} onChange={set(`a${n}`)} />}</Field>
        </div>
      ))}
      {own && <div className="s-end"><button type="button" className="s-btn is-quiet" style={{ marginLeft: -10 }} onClick={() => save(NONE)} disabled={saving}>Use the catalogue's questions again</button></div>}
      {dialog}
    </Sheet>
  );
};
