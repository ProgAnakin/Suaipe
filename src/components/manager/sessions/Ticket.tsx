import { Copy } from "lucide-react";
import { Pic } from "@/components/staff/parts";
import { when, whenInside } from "@/components/staff/days";
import { splitProductName } from "@/lib/productText";
import { canResendEmail, CODE_TTL_MS, codeDiscount, codeValidFrom, getSessionStatus, hoursUntilExpiry, isCodeExpired, sessionProductName, storeName, type Session } from "./types";

interface TicketProps {
  session: Session;
  image: string | null;
  /** marked on this screen a moment ago */
  justUsed: boolean;
  /** the store is worth a word: a manager sees them all */
  manyStores: boolean;
  copied: boolean;
  onCopy: () => void;
  redeeming: boolean;
  onRedeem: () => void;
  resending: boolean;
  /** one e-mail at a time */
  busy: boolean;
  onResend: () => void;
}

/** What the person at the till needs: may this code be accepted? One word says it. */
export const Ticket = ({ session: s, image, justUsed, manyStores, copied, onCopy, redeeming, onRedeem, resending, busy, onResend }: TicketProps) => {
  const ends = codeValidFrom(s) + CODE_TTL_MS, left = hoursUntilExpiry(s), expired = isCodeExpired(s);
  const { title, kind } = splitProductName(sessionProductName(s));
  const status = getSessionStatus(s), again = canResendEmail(s), discount = codeDiscount(s.discount_code);
  const [look, word, line] =
    s.discount_code && s.code_redeemed ? ["off", justUsed ? "Used" : "Already used", justUsed ? "Marked just now. It cannot be used again." : `${s.code_redeemed_at ? `${when(s.code_redeemed_at)}. ` : ""}Do not accept it again.`]
      : s.discount_code && expired ? ["wait", "Expired", `${when(ends)}. It was never used.`]
      : s.discount_code ? ["ok", "Valid", left !== null && left <= 4 ? `Only until ${whenInside(ends)}` : `Until ${whenInside(ends)}`]
      : status === "processing" ? ["off", "Being sent", "The code comes with the e-mail."]
      : ["bad", again ? "No code yet" : "No code", "The e-mail did not go out."];
  const send = <button type="button" className={`s-btn ${s.discount_code ? "" : "is-main"} w-full`} onClick={onResend} disabled={busy}>{resending ? "Sending…" : "Send the e-mail again"}</button>;

  return (
    <div className="s-ticket" data-state={look}>
      <div className="s-group">
        <div className={`s-band is-${look}`}>
          <div role="status" aria-live="polite"><p className="s-word">{word}</p><p>{line}</p></div>
          {image && <Pic src={image} />}
        </div>
        <div className="s-stub">
          <div><p className="s-strong">{[s.nome, s.cognome].filter(Boolean).join(" ") || "No name"}</p><p className="s-sub">{s.email}</p></div>
          <div>
            {s.discount_code && <div className="s-codeline"><span>{s.discount_code}</span><button type="button" className="s-btn is-quiet" onClick={onCopy}><Copy aria-hidden />{copied ? "Copied" : "Copy"}</button></div>}
            <p>{discount !== null ? <><b className="s-strong">{discount}% off</b> {title}</> : <>For {title}</>}</p>
          </div>
          {s.discount_code && !s.code_redeemed && <>
            <button type="button" className={`s-btn ${expired ? "" : "is-main"} w-full`} onClick={onRedeem} disabled={redeeming}>{redeeming ? "Saving…" : expired ? "Accept and mark as used" : "Mark as used"}</button>
            <p className="s-sub text-center">{expired ? "Codes last 24 hours. After that, you decide." : "A code works once. This cannot be undone."}</p>
          </>}
          {!s.discount_code && again && <>{send}<p className="s-sub text-center">It can be sent until 24 hours after the quiz.</p></>}
          {!s.discount_code && !again && status !== "processing" && <p className="s-sub">Too late to send it again: that works for 24 hours after the quiz.</p>}
        </div>
      </div>
      <dl className="s-group s-facts">
        <div><dt>E-mail</dt><dd>{s.email_sent ? `Sent ${whenInside(s.email_reserved_at ?? s.created_at)}` : status === "processing" ? "Being sent" : <b className="s-strong">Not sent</b>}
          {s.discount_code && !s.email_sent && status !== "processing" && (again ? <div className="mt-2">{send}</div> : <p className="s-sub">Too late to send it again.</p>)}</dd></div>
        <div><dt>Quiz</dt><dd>{when(s.created_at)}{manyStores && s.store_id && ` in ${storeName(s.store_id)}`}</dd></div>
        <div><dt>Product</dt><dd>{kind ? `${title}, ${kind}` : title}</dd></div>
        <div><dt>Match</dt><dd>{s.match_percent}%</dd></div>
      </dl>
    </div>
  );
};
