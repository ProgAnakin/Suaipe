import { useState, useEffect, useRef } from "react";
import { endStaffSession } from "@/lib/staffSession";
import { supabase } from "@/integrations/supabase/client";
import { LoginForm } from "@/components/stats/LoginForm";
import { MfaVerifyForm } from "@/components/stats/MfaVerifyForm";
import { SetUpSecondFactor } from "@/components/stats/SecondFactor";
import { NoAccess, NoAnswer } from "@/components/manager/RoleGate";
import { StaffLoading } from "@/components/staff/StaffDoor";
import { ConsulenteDashboard } from "@/components/consulente/ConsulenteDashboard";

// ─── Consulente — consultant training zone ────────────────────────────────────
// Auth state machine: login → (mfa) → role check → dashboard.
// Access is granted to any store_roles row — consulente, consulente_responsabile
// or manager. The training content itself is read-only here; managers author it
// from /manager.

type Step = "login" | "mfa" | "enroll" | "checking" | "dashboard" | "denied" | "loaderror";

const ALLOWED_ROLES = ["consulente", "consulente_responsabile", "manager"];

const Consulente = () => {
  const [step, setStep] = useState<Step>("checking");
  const [role, setRole] = useState<string | null>(null);
  // Set when 2FA enrolment succeeds, so its onClose (which also fires on
  // success) doesn't sign the user back out.
  const enrolledRef = useRef(false);

  // Verifies the signed-in user holds an allowed store_roles role.
  const resolveRole = async () => {
    let res;
    try {
      res = await supabase.from("store_roles").select("role").maybeSingle();
    } catch (err) {
      console.error("[suaipe] role lookup threw:", err);
      setStep("loaderror");
      return;
    }
    if (res.error) {
      // Network / server failure — NOT a permissions problem. Let the user
      // retry instead of wrongly telling a real consultant they have no access.
      console.error("[suaipe] role lookup failed:", res.error);
      setStep("loaderror");
      return;
    }
    if (!res.data || !ALLOWED_ROLES.includes(res.data.role)) {
      setStep("denied");
      return;
    }
    setRole(res.data.role);
    setStep("dashboard");
  };

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) {
        console.error("[suaipe] getSession failed:", error);
        setStep("login");
        return;
      }
      if (!data.session) {
        setStep("login");
        return;
      }
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel === "aal2") {
        await resolveRole();
      } else if (aal?.nextLevel === "aal2") {
        setStep("mfa");
      } else {
        // Enforce 2FA: an account with no TOTP factor must enrol before access.
        setStep("enroll");
      }
    }).catch((err) => {
      console.error("[suaipe] auth check threw:", err);
      setStep("login");
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setStep("login");
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const signOut = async () => { await endStaffSession(); setStep("login"); };
  const enter = () => { setStep("checking"); void resolveRole(); };

  switch (step) {
    case "checking": return <StaffLoading />;
    case "login": return (
      <LoginForm lead="With your staff account, to read the product guides." onLoginSuccess={enter} onMfaRequired={() => setStep("mfa")} onEnrollRequired={() => setStep("enroll")} />
    );
    case "mfa": return <MfaVerifyForm onVerified={enter} onCancel={signOut} />;
    case "enroll": return (
      <SetUpSecondFactor
        onEnabled={() => { enrolledRef.current = true; enter(); }}
        onClose={async () => {
          // It fires onClose on success too — don't sign out then.
          if (enrolledRef.current) { enrolledRef.current = false; return; }
          await signOut();
        }}
      />
    );
    case "denied": return <NoAccess onSignOut={signOut} />;
    case "loaderror": return <NoAnswer onRetry={enter} />;
    default: return <ConsulenteDashboard role={role} onLogout={signOut} />;
  }
};

export default Consulente;
