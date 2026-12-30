import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CodeInput } from "@/components/staff/CodeInput";
import { DoorError, StaffDoor } from "@/components/staff/StaffDoor";

interface MfaVerifyFormProps {
  onVerified: () => void;
  onCancel: () => void;
}

export const MfaVerifyForm = ({ onVerified, onCancel }: MfaVerifyFormProps) => {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleVerify = async () => {
    if (code.length !== 6) return;
    setLoading(true); setError("");
    const offline = "No connection to the server. Check the network and try again.";
    const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
    if (listErr) { setError(offline); setLoading(false); return; }
    const totp = factors?.totp?.[0];
    if (!totp) { setError("No authenticator app is set up on this account."); setLoading(false); return; }
    const { data: challenge, error: chalErr } = await supabase.auth.mfa.challenge({ factorId: totp.id });
    if (chalErr || !challenge) { setError(chalErr?.status ? "The code could not be checked. Try again." : offline); setLoading(false); return; }
    const { error: verErr } = await supabase.auth.mfa.verify({
      factorId: totp.id, challengeId: challenge.id, code,
    });
    setLoading(false);
    if (verErr && !verErr.status) setError(offline);
    else if (verErr) { setError("That code is not right. Type the one the app shows now."); setCode(""); }
    else onVerified();
  };

  return (
    <StaffDoor title="Enter your code" lead="Open the authenticator app on your phone and type the 6 digits it shows for Suaipe." open={4}>
      <CodeInput value={code} onChange={(v) => { setCode(v); setError(""); }} onEnter={handleVerify} bad={!!error} autoFocus />
      <DoorError>{error}</DoorError>
      <button type="button" className="s-btn is-main" onClick={handleVerify} disabled={loading || code.length !== 6}>{loading ? "Checking…" : "Confirm"}</button>
      <button type="button" className="s-btn is-quiet s-after" onClick={onCancel}>Use another account</button>
    </StaffDoor>
  );
};
