import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { CodeInput } from "@/components/staff/CodeInput";
import { DoorError, StaffDoor } from "@/components/staff/StaffDoor";
import { Sheet } from "@/components/staff/Layer";
import { useAsk } from "@/components/staff/useAsk";

interface SecondFactorProps {
  onClose: () => void;
  onEnabled: () => void;
}

type Step = "loading" | "ready" | "already" | "error";

/** Asks Supabase for a new authenticator key, unless the account has one. */
function useEnrolment(onDone: () => void) {
  const [step, setStep] = useState<Step>("loading");
  const [factor, setFactor] = useState({ id: "", qr: "", secret: "", uri: "" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = useCallback(async () => {
    setStep("loading");
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verified = factors?.totp?.filter((f) => f.status === "verified") ?? [];
    if (verified.length > 0) { setStep("already"); return; }
    const unverified = factors?.all?.filter((f) => f.factor_type === "totp" && f.status !== "verified") ?? []; // `totp` holds verified ones only
    for (const f of unverified) await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error: enrollErr } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Suaipe Manager" });
    if (enrollErr || !data) { setStep("error"); return; }
    setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri });
    setStep("ready");
  }, []);
  useEffect(() => { start().catch(() => setStep("error")); }, [start]);

  const confirm = async () => {
    if (code.length !== 6 || busy) return;
    setBusy(true); setError("");
    const { error: verErr } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    setBusy(false);
    if (verErr) { setError(verErr.status ? "That code is not right. Type the one the app shows now." : "No connection to the server. Check the network and try again."); if (verErr.status) setCode(""); return; }
    toast.success("Two-step sign-in is on.");
    onDone();
  };
  return { step, factor, code, busy, error, confirm, retry: () => start().catch(() => setStep("error")), setCode: (v: string) => { setCode(v); setError(""); } };
}
type Enrolment = ReturnType<typeof useEnrolment>;

const Key = ({ secret }: { secret: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="s-key"><span>{secret.replace(/(.{4})(?=.)/g, "$1 ")}</span>
      <button type="button" className="s-btn is-quiet" onClick={() => navigator.clipboard?.writeText(secret).then(() => setCopied(true), () => {})}>{copied ? "Copied" : "Copy"}</button>
    </div>
  );
};

const Steps = ({ e, button }: { e: Enrolment; button: string }) => (
  <>
    <DoorError>{e.step === "error" ? "Setup error. Try again." : e.error}</DoorError>
    {e.step === "error"
      ? <button type="button" className="s-btn is-main" onClick={e.retry}>Try again</button>
      : <>
          <CodeInput value={e.code} onChange={e.setCode} onEnter={e.confirm} bad={!!e.error} />
          <button type="button" className="s-btn is-main" onClick={e.confirm} disabled={e.step !== "ready" || e.busy || e.code.length !== 6}>{e.step === "loading" ? "Preparing…" : e.busy ? "Checking…" : button}</button>
        </>}
  </>
);

const Square = ({ qr }: { qr: string }) => <div className="s-qr">{qr && <img src={qr} alt="Square code for your authenticator app" className="h-full w-full" />}</div>;

/** The page after the first sign-in: no account works without a second factor. */
export const SetUpSecondFactor = ({ onClose, onEnabled }: SecondFactorProps) => {
  const e = useEnrolment(() => { onEnabled(); onClose(); });
  const [key, setKey] = useState(false);
  const [square, setSquare] = useState(false); // a phone cannot point its camera at itself: there the key comes first
  return (
    <StaffDoor title="Protect your account" className={`has-qr ${square ? "is-open" : ""}`}
      pane={<>
        <Square qr={e.factor.qr} />
        <div className="s-qrnote grid justify-items-center text-center">
          <button type="button" className="s-btn is-quiet" onClick={() => setKey((v) => !v)} aria-expanded={key}>{key ? "Hide the key" : "Can't scan it? Show the key"}</button>
          {key && <Key secret={e.factor.secret} />}
        </div>
      </>}>
      <ol className="s-steps">
        <li>Get an authenticator app on your phone, such as <b className="s-strong">Google Authenticator</b> or <b className="s-strong">Authy</b>.</li>
        <li className="s-only-wide">Point it at the square code.</li>
        <li className="s-only-phone">Give the app this key.
          <Key secret={e.factor.secret} />
          <div className="-mx-2.5 flex flex-wrap justify-between">
            {e.factor.uri && <a className="s-btn is-quiet" href={e.factor.uri}>Open the app</a>}
            <button type="button" className="s-btn is-quiet" onClick={() => setSquare((v) => !v)}>{square ? "Hide the square code" : "Show the square code"}</button>
          </div>
        </li>
        <li>Type the 6 digits it shows.</li>
      </ol>
      <Steps e={e} button="Turn on and enter" />
      <button type="button" className="s-btn is-quiet s-after" onClick={onClose}>Use another account</button>
    </StaffDoor>
  );
};

/** The same matter from the account menu: on or off. */
export const SecondFactorSheet = ({ onClose }: { onClose: () => void }) => {
  const e = useEnrolment(onClose);
  const { ask, dialog } = useAsk();
  const [failed, setFailed] = useState(false);
  const turnOff = async () => {
    if (!(await ask({ title: "Turn off two-step sign-in?", text: "The next sign-in will ask you to set it up again.", yes: "Turn off", destroy: true }))) return;
    const { data: factors } = await supabase.auth.mfa.listFactors();
    for (const f of factors?.totp ?? []) if ((await supabase.auth.mfa.unenroll({ factorId: f.id })).error) return setFailed(true);
    onClose();
  };
  return (
    <Sheet title="Two-step sign-in" onClose={onClose} short>
      {e.step === "already" ? (
        <>
          <div><p className="s-state is-ok">On</p><p className="s-sub mt-1">Every sign-in asks for the code of your authenticator app.</p></div>
          <DoorError>{failed ? "Not turned off. Try again." : ""}</DoorError>
          <button type="button" className="s-btn is-danger justify-self-start" style={{ marginLeft: -10 }} onClick={turnOff}>Turn off</button>
        </>
      ) : e.step === "loading" ? <p className="s-sub" role="status">Preparing…</p> : (
        <div className="s-form">
          {e.step === "ready" && <><p className="s-sub">Point your authenticator app at the square code, then type the 6 digits it shows.</p><Square qr={e.factor.qr} /><Key secret={e.factor.secret} /></>}
          <Steps e={e} button="Turn on" />
        </div>
      )}
      {dialog}
    </Sheet>
  );
};
