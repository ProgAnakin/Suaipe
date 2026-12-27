import { useCallback, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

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
  if (state === "checking") return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" role="status" aria-label="Loading" />
    </div>
  );
  const denied = state === "denied";
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-8 text-center">
      <h1 className="text-xl font-bold text-foreground">{denied ? "No access" : "Connection problem"}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        {denied
          ? "This account has no role that works here. Ask a manager to assign you one from the Roles tab."
          : "We couldn't verify your account. Check the connection and try again."}
      </p>
      <button onClick={denied ? onSignOut : check}
        className="min-h-[44px] rounded-xl border border-border bg-card px-5 text-sm font-semibold text-foreground active:scale-95">
        {denied ? "Sign out" : "Try again"}
      </button>
    </div>
  );
};
