import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ManagerDashboard, type StaffRole } from "@/components/manager/ManagerDashboard";

// ─── Manager — auth guard ─────────────────────────────────────────────────────
// Verifies the Supabase session (redirects to /stats, the login, if there is none or it has no second factor)
// and the role: without one of the two that may work here, every "save" would touch no row.

const AdminSpinner = () => (
  <div className="flex min-h-screen items-center justify-center bg-background">
    <div className="flex flex-col items-center gap-3">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      <div className="text-muted-foreground text-sm">Loading…</div>
    </div>
  </div>
);

type Step = "checking" | "ready" | "denied" | "loaderror";

const Manager = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("checking");
  const [role, setRole] = useState<StaffRole | null>(null);

  const check = useCallback(async () => {
    setStep("checking");
    const toLogin = () => navigate("/stats", { replace: true });
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) return toLogin();
      // Enforce MFA (aal2). /manager delegates login + enrolment to /stats, so
      // bounce there whenever the session isn't fully 2FA-verified — including
      // accounts with no TOTP factor yet (which /stats now forces to enrol).
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel !== "aal2") return toLogin();
    } catch (err) {
      console.error("[suaipe] auth check threw:", err);
      return toLogin();
    }
    const { data: roles, error } = await supabase.rpc("get_my_store_role");
    if (error) {
      // no answer is not "no role"
      console.error("[suaipe] role lookup failed:", error.message);
      return setStep("loaderror");
    }
    const mine = roles?.[0];
    if (mine?.role === "manager") setRole({ role: "manager", store_id: null });
    else if (mine?.role === "consulente_responsabile" && mine.store_id) setRole({ role: "consulente_responsabile", store_id: mine.store_id });
    else return setStep("denied");
    setStep("ready");
  }, [navigate]);

  useEffect(() => {
    check();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) navigate("/stats", { replace: true });
    });
    return () => listener.subscription.unsubscribe();
  }, [check, navigate]);

  if (step === "checking") return <AdminSpinner />;

  if (step !== "ready" || !role) {
    const denied = step === "denied";
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-8 text-center">
        <h1 className="text-xl font-bold text-foreground">{denied ? "No access" : "Connection problem"}</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          {denied
            ? "This account has no role that works here. Ask a manager to assign you one from the Roles tab."
            : "We couldn't verify your account. Check the connection and try again."}
        </p>
        <button
          onClick={denied ? () => supabase.auth.signOut() : check}
          className="min-h-[44px] rounded-xl border border-border bg-card px-5 text-sm font-semibold text-foreground active:scale-95"
        >
          {denied ? "Sign out" : "Try again"}
        </button>
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div key="manager" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <ManagerDashboard userRole={role} onLogout={() => navigate("/stats", { replace: true })} />
      </motion.div>
    </AnimatePresence>
  );
};

export default Manager;
