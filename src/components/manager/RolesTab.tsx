import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { STORES } from "@/data/stores";
import { Sheet } from "@/components/staff/Layer";
import { Bones, Choices, Field, Input, None, Pick, Right, Warn } from "@/components/staff/parts";
import { useAsk } from "@/components/staff/useAsk";

interface RoleRow {
  id: string;
  user_id: string;
  user_email: string;
  role: string;
  store_id: string | null;
  created_at: string;
}

type RoleType = "manager" | "consulente_responsabile" | "consulente";

const ROLES: Array<{ value: RoleType; word: string; hint: string }> = [
  { value: "consulente", word: "Consultant", hint: "Reads the guides, nothing else" },
  { value: "consulente_responsabile", word: "Store responsible", hint: "Products, customers and stats of one store" },
  { value: "manager", word: "Manager", hint: "Everything, in all stores" },
];
const storeName = (id: string | null) => STORES.find((s) => s.id === id)?.shortName ?? id;
const roleSentence = (r: RoleRow) => {
  const role = ROLES.find((x) => x.value === r.role)?.word ?? r.role;
  return r.store_id ? `${role} for ${storeName(r.store_id)}` : role;
};

/**
 * /manager → Staff: who may open which part.
 *
 * All mutations go through SECURITY DEFINER RPCs that verify the caller is a manager and refuse self-deletion
 * (migration `20260518000002_store_roles_admin_rpc.sql`).
 */
export function RolesTab() {
  const [rows, setRows] = useState<RoleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** the person whose sheet is open; "new" = nobody yet */
  const [open, setOpen] = useState<RoleRow | "new" | null>(null);
  const [me, setMe] = useState("");
  useEffect(() => { supabase.auth.getSession().then(({ data }) => setMe(data.session?.user.email?.toLowerCase() ?? ""), () => {}); }, []);

  const fetchRoles = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: rpcErr } = await supabase.rpc("list_store_roles_admin");
    if (rpcErr) {
      setError(rpcErr.message);
      setRows([]);
    } else {
      setRows(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchRoles(); }, [fetchRoles]);

  return (
    <>
      <div className="s-top">
        <div><h1 className="s-title">Staff</h1><p className="s-sub">Who may work here, and on what.</p></div>
        <button type="button" className="s-btn is-main" onClick={() => setOpen("new")}>Add a person</button>
      </div>
      {error && (
        <Warn title="The list could not be loaded" action={<button type="button" className="s-btn is-quiet" onClick={fetchRoles}>Try again</button>}>
          {error.includes("forbidden") ? "Only a manager may see and change who works here." : error}
        </Warn>
      )}
      {loading ? <Bones rows={3} label="Loading staff" /> : rows.length === 0 ? !error && (
        <div className="s-group"><None art title="Nobody has a role yet">Add the first person above.</None></div>
      ) : (
        <div className="s-group">
          {rows.map((r) => (
            <button key={r.id} type="button" className="s-row" onClick={() => setOpen(r)}>
              <span className="s-main"><span className="s-strong">{r.user_email}{r.user_email.toLowerCase() === me && <span className="s-sub"> (you)</span>}</span><span className="s-sub">{roleSentence(r)}</span></span>
              <Right className="s-go" aria-hidden />
            </button>
          ))}
        </div>
      )}
      {open && <PersonSheet person={open === "new" ? null : open} me={me} onClose={() => setOpen(null)} onDone={(said) => { setOpen(null); toast.success(said); void fetchRoles(); }} />}
    </>
  );
}

const PersonSheet = ({ person, me, onClose, onDone }: { person: RoleRow | null; me: string; onClose: () => void; onDone: (said: string) => void }) => {
  const [email, setEmail] = useState(person?.user_email ?? "");
  const [role, setRole] = useState<RoleType>((person?.role as RoleType) ?? "consulente_responsabile");
  const [store, setStore] = useState(person?.store_id ?? STORES[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { ask, dialog } = useAsk();
  const address = email.trim().toLowerCase(), own = address === me;

  const save = async () => {
    if (!address || busy) return;
    // whoever is on this page is a manager: any other role for their own account locks them out of it at once
    if (role !== "manager" && own && !(await ask({ title: "Change your own account?", text: "You will lose access to this page immediately, and another manager will have to restore it.", yes: "Change it", destroy: true }))) return;
    setBusy(true); setError("");
    const { error: rpcErr } = await supabase.rpc("upsert_store_role_admin", {
      p_user_email: address,
      p_role: role,
      // Only a store responsible is pinned to a store; a manager and a consultant are not.
      p_store_id: role === "consulente_responsabile" ? store : null,
    });
    setBusy(false);
    if (rpcErr) return setError(`Nothing was saved. ${rpcErr.message}`);
    onDone(`Role saved for ${address}.`);
  };

  const remove = async () => {
    if (!person || !(await ask({ title: `Remove ${person.user_email}?`, text: "This account will no longer open any part of the staff area.", yes: "Remove", destroy: true }))) return;
    setBusy(true); setError("");
    const { error: rpcErr } = await supabase.rpc("delete_store_role_admin", { p_role_id: person.id });
    setBusy(false);
    if (rpcErr) return setError(`Not removed. ${rpcErr.message}`);
    onDone("Access removed.");
  };

  return (
    <Sheet title={person ? "Change a role" : "Add a person"} onClose={onClose}
      action={<button type="button" className="s-btn is-main" onClick={save} disabled={busy || !address}>{busy ? "Saving…" : "Save"}</button>}>
      {error && <p role="alert" className="s-help is-bad">{error}</p>}
      <Field label="E-mail" help={person ? undefined : "The account must exist already: Supabase, Authentication, Users. A person has one role; saving again replaces it."}>
        {(p) => <Input {...p} type="email" autoComplete="off" autoCapitalize="none" readOnly={!!person} value={email} onChange={(e) => setEmail(e.target.value)} />}
      </Field>
      <Choices label="Role" value={role} onChange={setRole} options={ROLES} />
      {role === "consulente_responsabile" && (
        <Field label="Store">{(p) => <Pick {...p} value={store} onChange={(e) => setStore(e.target.value)}>{STORES.map((s) => <option key={s.id} value={s.id}>{s.shortName}</option>)}</Pick>}</Field>
      )}
      {person && (
        <div className="s-end">
          {own ? <p className="s-sub">You cannot remove your own access: another manager has to do it.</p>
            : <button type="button" className="s-btn is-danger" onClick={remove} disabled={busy}>Remove access</button>}
        </div>
      )}
      {dialog}
    </Sheet>
  );
};
