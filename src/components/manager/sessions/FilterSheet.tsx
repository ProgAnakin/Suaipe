import { Sheet } from "@/components/staff/Layer";
import { Choices, Field, Input, Pick } from "@/components/staff/parts";
import { STATUS_WORDS } from "./types";
import type { useSessionsData } from "./useSessionsData";

export const FilterSheet = ({ data: d, onClose }: { data: ReturnType<typeof useSessionsData>; onClose: () => void }) => (
  <Sheet title="Filter" onClose={onClose}>
    <Choices label="E-mail" value={d.statusFilter} onChange={d.setStatusFilter}
      options={[{ value: "all", word: <>All <span className="s-sub">{d.counts.all}</span></> }, ...(["sent", "processing", "no_email", "failed"] as const).map((f) => ({ value: f, word: <>{STATUS_WORDS[f]} <span className="s-sub">{d.counts[f]}</span></> }))]} />
    <div className="grid grid-cols-2 gap-3">
      <Field label="From">{(p) => <Input {...p} type="date" value={d.filterDateFrom} onChange={(e) => d.setFilterDateFrom(e.target.value)} />}</Field>
      <Field label="To">{(p) => <Input {...p} type="date" value={d.filterDateTo} onChange={(e) => d.setFilterDateTo(e.target.value)} />}</Field>
    </div>
    <Field label="Product">{(p) => <Pick {...p} value={d.filterProductId} onChange={(e) => d.setFilterProductId(e.target.value)}><option value="">All products</option>{d.productOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Pick>}</Field>
    <div className="grid grid-cols-2 gap-3">
      <Field label="Match from, %">{(p) => <Input {...p} type="number" inputMode="numeric" min={0} max={100} placeholder="0" value={d.filterMatchMin} onChange={(e) => d.setFilterMatchMin(e.target.value)} />}</Field>
      <Field label="Match to, %">{(p) => <Input {...p} type="number" inputMode="numeric" min={0} max={100} placeholder="100" value={d.filterMatchMax} onChange={(e) => d.setFilterMatchMax(e.target.value)} />}</Field>
    </div>
    {(d.hasAdvancedFilter || d.statusFilter !== "all") && <div className="s-end"><button type="button" className="s-btn is-quiet" style={{ marginLeft: -10 }} onClick={() => { d.clearAdvanced(); d.setStatusFilter("all"); }}>Clear the filter</button></div>}
  </Sheet>
);
