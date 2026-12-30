import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useLockoutCountdown } from "@/hooks/useLockoutCountdown";
import { DoorError, StaffDoor } from "@/components/staff/StaffDoor";
import { PasswordField } from "@/components/staff/PasswordField";

interface LoginFormProps {
  onLoginSuccess: () => void;
  onMfaRequired: () => void;
  /** Called after a password login when the account has NO 2FA factor enrolled.
   *  When provided, the caller enforces enrolment before granting access. */
  onEnrollRequired?: () => void;
  /** Whose door it is; /consulente has its own words. */
  lead?: string;
}

// Rate limiting is enforced server-side via check_login_rate_limit RPC.
export const LoginForm = ({
  onLoginSuccess,
  onMfaRequired,
  onEnrollRequired,
  lead = "For the people who run the stores.",
}: LoginFormProps) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { lockedSeconds, isLocked, setLockedSeconds } = useLockoutCountdown();

  const handleLogin = async () => {
    if (!email.trim() || !password.trim() || isLocked) return;
    setLoading(true); setError("");

    const { data: limitData } = await supabase.rpc("check_login_rate_limit", {
      p_email: email.trim().toLowerCase(),
    });
    const limit = limitData as { locked: boolean; locked_seconds: number } | null;
    if (limit?.locked) {
      setLockedSeconds(limit.locked_seconds);
      setLoading(false);
      setError("Too many attempts. Try again in a few minutes.");
      return;
    }

    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(), password,
    });

    // Awaited: a Supabase call that nobody waits for is never sent, and without this row the lock never counts anything.
    if (!authError || (authError.status && authError.status < 500)) await supabase.rpc("record_login_attempt", {
      p_email: email.trim().toLowerCase(),
      p_success: !authError,
    }).then(undefined, () => {}); // (an attempt that cannot be recorded does not keep staff out: Supabase has a limit of its own)

    setLoading(false);
    if (authError) {
      // no status = nobody answered: the password was not even looked at
      setError(!authError.status || authError.status >= 500 ? "No connection to the server. Check the network and try again." : authError.status === 429 ? "Too many attempts. Try again in a few minutes." : "E-mail or password is not right.");
    } else {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel === "aal2") {
        onLoginSuccess();
      } else if (aal?.nextLevel === "aal2") {
        onMfaRequired();
      } else if (onEnrollRequired) {
        // No TOTP factor enrolled — enforce enrolment before granting access.
        onEnrollRequired();
      } else {
        onLoginSuccess();
      }
    }
  };

  return (
    <StaffDoor title="Sign in" lead={lead}>
      <form className="contents" noValidate onSubmit={(e) => { e.preventDefault(); void handleLogin(); }}>
        <div className="s-field">
          <label htmlFor="staff-email">E-mail</label>
          <input id="staff-email" type="email" className="s-in" value={email} autoComplete="email" autoCapitalize="none" onChange={(e) => { setEmail(e.target.value); setError(""); }} />
        </div>
        <PasswordField label="Password" value={password} autoComplete="current-password" onChange={(e) => { setPassword(e.target.value); setError(""); }} />
        <DoorError>{error}</DoorError>
        <button type="submit" className="s-btn is-main" disabled={loading || isLocked || !email.trim() || !password.trim()}>
          {loading ? "Signing in…" : isLocked ? `Locked, ${lockedSeconds} s` : "Sign in"}
        </button>
      </form>
      <p className="s-sub">Forgot the password? Ask whoever gave you this account.</p>
    </StaffDoor>
  );
};
