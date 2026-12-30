import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, ChartColumn, CircleEllipsis, History, Package, Users } from "lucide-react";
import mark from "@/assets/suaipe-mark.webp";
import { getStoreById } from "@/data/stores";
import { useViewportKeyboard } from "@/hooks/useViewportKeyboard";
import { supabase } from "@/integrations/supabase/client";
import { SecondFactorSheet } from "@/components/stats/SecondFactor";
import { Menu, MenuItem } from "./Layer";
import { mayOpen, RARE, useGoTo, type Place } from "./places";
import { useLeave } from "./unsaved";

interface StaffShellProps {
  role: string | null;
  storeId?: string | null;
  place: Place;
  onSignOut: () => void;
  /** Between the places and the account: the language of the guides. */
  extra?: ReactNode;
  children: ReactNode;
}

const DAILY = [["products", "Products", Package], ["customers", "Customers", Users], ["stats", "Stats", ChartColumn], ["guides", "Guides", BookOpen]] as const;

/** The bar of every staff page: one level of places, and the account. A consultant has one place, so no bar of places. */
export const StaffShell = ({ role, storeId, place, onSignOut, extra, children }: StaffShellProps) => {
  const navigate = useNavigate();
  const goTo = useGoTo();
  const { mayLeave, dialog } = useLeave();
  const [email, setEmail] = useState("");
  const [secondFactor, setSecondFactor] = useState(false);
  useViewportKeyboard();
  useEffect(() => { supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? ""), () => {}); }, []);

  const places = role === "manager" || role === "consulente_responsabile";
  const open = async (to: Place) => { if (to !== place && await mayLeave()) goTo(to); };
  const leave = (go: () => void) => async () => { if (await mayLeave()) go(); };
  const who = role === "manager" ? "Manager" : role === "consulente_responsabile" ? `Responsible for ${getStoreById(storeId ?? "")?.shortName ?? "a store"}` : "Consultant";

  const buttons = (icons: boolean) => <>
    {DAILY.map(([id, word, Icon]) => <button key={id} type="button" aria-current={id === place ? "page" : undefined} onClick={() => open(id)}>{icons && <Icon aria-hidden />}{word}</button>)}
    {role === "manager"
      ? <Menu label="More" className={RARE.some((r) => r.id === place) ? "is-here" : ""} word={icons ? <><CircleEllipsis aria-hidden />More</> : "More"} align={icons ? "end" : "start"}>
          {RARE.map((r) => <MenuItem key={r.id} hint={r.hint} on={r.id === place || undefined} onSelect={() => open(r.id)}>{r.word}</MenuItem>)}
        </Menu>
      : mayOpen(role, "history") && <button type="button" aria-current={place === "history" ? "page" : undefined} onClick={() => open("history")}>{icons && <History aria-hidden />}History</button>}
  </>;

  return (
    <div className="staff">
      <header className="s-bar"><div>
        <img src={mark} alt="Suaipe" />
        {places && <nav aria-label="Places">{buttons(false)}</nav>}
        <span className="s-sp" />
        {extra}
        <Menu label="Account" className="" word="Account" align="end">
          <div className="s-who"><p className="s-strong" style={{ overflowWrap: "anywhere" }}>{email}</p><p className="s-cap">{who}</p></div>
          <hr />
          <MenuItem onSelect={() => setSecondFactor(true)}>Two-step sign-in</MenuItem>
          <hr />
          <MenuItem hint="Signs you out" onSelect={leave(() => navigate("/"))}>Back to the kiosk</MenuItem>
          <MenuItem onSelect={leave(onSignOut)}>Sign out</MenuItem>
        </Menu>
      </div></header>
      <main className={`s-page ${places ? "has-tabs" : ""}`}>{children}</main>
      {places && <nav className="s-tabs" aria-label="Places">{buttons(true)}</nav>}
      {secondFactor && <SecondFactorSheet onClose={() => setSecondFactor(false)} />}
      {dialog}
    </div>
  );
};
