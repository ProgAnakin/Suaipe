import { useState, useEffect, lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { DoorError, StaffDoor } from "@/components/staff/StaffDoor";
import { PasswordField } from "@/components/staff/PasswordField";

const MfaVerifyForm = lazy(() => import("@/components/stats/MfaVerifyForm").then((m) => ({ default: m.MfaVerifyForm })));
const LINK_CHECK_MS = 10_000;

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  // Supabase fires PASSWORD_RECOVERY when the recovery token in the URL is valid
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const [needsCode, setNeedsCode] = useState(false);
  const [expired, setExpired] = useState(() => window.location.hash.includes("error"));
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setExpired(true), LINK_CHECK_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  const handleReset = async () => {
    setError("");
    if (password.length < 6) {
      setError("The password must be at least 6 characters long.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    setLoading(true);
    // an account with a second factor may change its password only after giving the code
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") { setLoading(false); setNeedsCode(true); return; }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) {
      setError("Could not update the password. Please try again.");
    } else {
      navigate("/stats");
    }
  };

  if (needsCode) return <Suspense fallback={null}><MfaVerifyForm onVerified={() => { setNeedsCode(false); void handleReset(); }} onCancel={() => setNeedsCode(false)} /></Suspense>;

  return (
    <StaffDoor title="New password" open={ready ? 11 : 18}
      lead={ready ? "Choose a new password for your account." : expired ? "This link is no longer valid. Ask whoever gave you this account for a new one." : "Checking your link…"}>
      {ready && (
        <form className="contents" onSubmit={(e) => { e.preventDefault(); void handleReset(); }}>
          <PasswordField label="New password (at least 6 characters)" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
          <PasswordField label="The same again" value={confirm} autoComplete="new-password" onChange={(e) => setConfirm(e.target.value)} />
          <DoorError>{error}</DoorError>
          <button type="submit" className="s-btn is-main" disabled={loading || !password || !confirm}>{loading ? "Saving…" : "Save password"}</button>
        </form>
      )}
    </StaffDoor>
  );
};

export default ResetPassword;
