import { useState, useEffect, useRef } from "react";
import { endStaffSession } from "@/lib/staffSession";
import { supabase } from "@/integrations/supabase/client";
import { LoginForm } from "@/components/stats/LoginForm";
import { MfaVerifyForm } from "@/components/stats/MfaVerifyForm";
import { SetUpSecondFactor } from "@/components/stats/SecondFactor";
import { Dashboard } from "@/components/stats/Dashboard";
import { RoleGate } from "@/components/manager/RoleGate";
import { StaffLoading } from "@/components/staff/StaffDoor";
import type { AuthStep } from "@/components/stats/types";

// ─── Stats — auth state machine ───────────────────────────────────────────────
// Renders LoginForm → MfaVerifyForm → Dashboard based on the current auth step.

const Stats = () => {
  const [authStep, setAuthStep] = useState<AuthStep>("login");
  const [checking, setChecking] = useState(true);
  // Set when 2FA enrolment succeeds, so its onClose (which also fires on
  // success) doesn't sign the user back out.
  const enrolledRef = useRef(false);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) {
        console.error("[suaipe] getSession failed:", error);
        setAuthStep("login");
        setChecking(false);
        return;
      }
      if (data.session) {
        const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aal?.currentLevel === "aal2") {
          setAuthStep("dashboard");
        } else if (aal?.nextLevel === "aal2") {
          setAuthStep("mfa");
        } else {
          // Enforce 2FA: an account with no TOTP factor must enrol before access.
          setAuthStep("enroll");
        }
      } else {
        setAuthStep("login");
      }
      setChecking(false);
    }).catch((err) => {
      console.error("[suaipe] auth check threw:", err);
      setAuthStep("login");
      setChecking(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === "SIGNED_OUT") setAuthStep("login");
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  if (checking) return <StaffLoading />;
  const signOut = async () => { await endStaffSession(); setAuthStep("login"); };
  if (authStep === "login") return (
    <LoginForm onLoginSuccess={() => setAuthStep("dashboard")} onMfaRequired={() => setAuthStep("mfa")} onEnrollRequired={() => setAuthStep("enroll")} />
  );
  if (authStep === "mfa") return <MfaVerifyForm onVerified={() => setAuthStep("dashboard")} onCancel={signOut} />;
  if (authStep === "enroll") return (
    <SetUpSecondFactor
      onEnabled={() => { enrolledRef.current = true; setAuthStep("dashboard"); }}
      onClose={async () => {
        // It fires onClose on success too — don't sign out then.
        if (enrolledRef.current) { enrolledRef.current = false; return; }
        await signOut();
      }}
    />
  );
  return <RoleGate onSignOut={signOut}>{(role) => <Dashboard userRole={role} onLogout={() => setAuthStep("login")} />}</RoleGate>;
};

export default Stats;
