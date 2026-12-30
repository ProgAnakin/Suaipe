import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { endStaffSession } from "@/lib/staffSession";
import { supabase } from "@/integrations/supabase/client";
import { ManagerDashboard } from "@/components/manager/ManagerDashboard";
import { RoleGate } from "@/components/manager/RoleGate";
import { StaffLoading } from "@/components/staff/StaffDoor";

// ─── Manager — auth guard ─────────────────────────────────────────────────────
// Verifies the Supabase session: no session, or one without the second factor, goes to /stats (the login).
// Then the role (RoleGate).

const Manager = () => {
  const navigate = useNavigate();
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    const toLogin = () => navigate("/stats", { replace: true });
    const check = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) return toLogin();
      // Enforce MFA (aal2). /manager delegates login + enrolment to /stats, so
      // bounce there whenever the session isn't fully 2FA-verified — including
      // accounts with no TOTP factor yet (which /stats now forces to enrol).
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel !== "aal2") return toLogin();
      setAuthed(true);
    };
    check().catch((err) => { console.error("[suaipe] auth check threw:", err); toLogin(); });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => { if (!session) toLogin(); });
    return () => listener.subscription.unsubscribe();
  }, [navigate]);

  if (!authed) return <StaffLoading />;

  const toStats = () => navigate("/stats", { replace: true });
  return (
    <RoleGate onSignOut={async () => { await endStaffSession(); toStats(); }}>
      {(role) => <ManagerDashboard userRole={role} onLogout={toStats} />}
    </RoleGate>
  );
};

export default Manager;
