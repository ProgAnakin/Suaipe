import { useCallback, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { StaffDoor, StaffLoading } from "@/components/staff/StaffDoor";

/** The two roles that see leads and change a catalogue. */
export type StaffRole = { role: "manager"; store_id: null } | { role: "consulente_responsabile"; store_id: string };

/**
 * Lets a signed-in account into /manager or /stats only with a role that works there. Row-Level Security refuses the others anyway,
 * but without an error: every number would read 0 and every "save" would touch no row.
 */
export const RoleGate = ({ onSignOut, children }: { onSignOut: () => void; children: (role: StaffRole) => ReactNode }) => {
  const [state, setState] = useState<"checking" | "denied" | "unanswered" | StaffRole>("checking");

  const check = useCallback(async () => {
    setState("checking");
    const { data, error } = await supabase.rpc("get_my_store_role");
    if (error) { // no answer is not "no role"
      console.error("[suaipe] role lookup failed:", error.message);
      return setState("unanswered");
    }
    const mine = data?.[0];
    if (mine?.role === "manager") setState({ role: "manager", store_id: null });
    else if (mine?.role === "consulente_responsabile" && mine.store_id) setState({ role: "consulente_responsabile", store_id: mine.store_id });
    else setState("denied");
  }, []);
  useEffect(() => { check(); }, [check]);

  if (typeof state === "object") return <>{children(state)}</>;
  if (state === "checking") return <StaffLoading />;
  return state === "denied" ? <NoAccess onSignOut={onSignOut} /> : <NoAnswer onRetry={check} />;
};

export const NoAccess = ({ onSignOut }: { onSignOut: () => void }) => (
  <StaffDoor title="No access" lead="This account has no role that works here. Ask a manager to give you one." open={18}>
    <button type="button" className="s-btn is-main" onClick={onSignOut}>Sign out</button>
  </StaffDoor>
);

export const NoAnswer = ({ onRetry }: { onRetry: () => void }) => (
  <StaffDoor title="Connection problem" lead="We couldn't verify your account. Check the connection and try again." open={18}>
    <button type="button" className="s-btn is-main" onClick={onRetry}>Try again</button>
  </StaffDoor>
);
