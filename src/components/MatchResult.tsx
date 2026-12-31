import { motion, AnimatePresence } from "framer-motion";
import { useRef, useState } from "react";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import type { Product } from "@/data/products";
import { useResultActions } from "@/hooks/useResultActions";
import { useLang } from "@/i18n/LanguageContext";
import { PinPad } from "@/components/PinPad";
import { kioskPhoto } from "@/lib/productPhoto";

interface MatchResultProps {
  product: Product;
  /** the percent this store gives with the code; 0 = none, and then no code is mentioned */
  discount: number;
  /** what the e-mail really carries, already in the visitor's language */
  itemsText: string;
  /** the product's topics the visitor said yes to */
  reasons: string[];
  userName: string;
  userEmail: string;
  onClaim: () => void;
  onChangeEmail: (email: string) => void;
  claiming?: boolean;
  claimError?: boolean;
}

const MatchResult = ({
  product, discount, itemsText, reasons, userName, userEmail,
  onClaim, onChangeEmail, claiming = false, claimError = false,
}: MatchResultProps) => {
  const { t } = useLang();
  const [imgError, setImgError] = useState(false);
  const {
    claim, invalidEmail, onEmailTap, correcting, closeCorrection, saveEmail,
    pinVerified, onPinValid, newEmail, setNewEmail, newEmailInvalid,
  } = useResultActions({ userEmail, claiming, onClaim, onChangeEmail });

  const correction = useRef<HTMLDivElement>(null);
  useFocusTrap(correction, closeCorrection, correcting);

  const cta = discount > 0 ? t.result.cta : t.result.ctaNoDiscount;

  return (
    // The page itself never scrolls on the kiosk, so this screen scrolls INSIDE itself: on a short
    // screen (an 11" iPad in landscape, a phone) the content used to be clipped top and bottom and
    // the "I want it" button sat below the edge, out of reach. `my-auto` on the content centres it
    // when there is room and lets it start at the top when there is not; the button is sticky.
    <div className="relative flex h-dvh flex-col items-center overflow-y-auto overflow-x-hidden px-6 py-6 short:py-3">

      {/* ── Background — cosmic dark (no filter:blur, iPad Safari safe) ── */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        style={{
          background:
            "radial-gradient(ellipse 120% 90% at 50% 30%, hsl(230, 55%, 22%) 0%, hsl(230, 60%, 12%) 60%, hsl(230, 65%, 8%) 100%)",
        }}
      >
        {/* Edge vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 95% 90% at 50% 50%, transparent 35%, hsla(230, 65%, 6%, 0.70) 100%)",
          }}
        />

        {/* Grain */}
        <svg aria-hidden className="absolute inset-0 h-full w-full opacity-[0.025]">
          <filter id="mr-grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#mr-grain)" />
        </svg>
      </div>

      {/* ── Change-email modal ────────────────────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {correcting && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={closeCorrection}
          >
            <motion.div
              ref={correction} role="dialog" aria-modal="true" aria-label={pinVerified ? t.changeEmail.editTitle : t.changeEmail.accessTitle}
              className="mx-6 w-full max-w-xs rounded-2xl border border-border bg-card p-6 shadow-2xl"
              initial={{ scale: 0.92, y: 16 }} animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              {!pinVerified ? (
                <>
                  <p className="mb-1 text-center text-lg font-bold leading-snug text-foreground">{t.changeEmail.accessTitle}</p>
                  <p className="mb-5 text-balance text-center text-base leading-snug text-muted-foreground">
                    {t.changeEmail.pinPrompt}
                  </p>

                  <PinPad onValid={onPinValid} />

                  <button
                    onClick={closeCorrection}
                    className="mt-2 min-h-12 w-full text-center text-base text-muted-foreground active:opacity-70"
                  >
                    {t.changeEmail.cancel}
                  </button>
                </>
              ) : (
                <>
                  <p className="mb-1 text-center text-lg font-bold leading-snug text-foreground">{t.changeEmail.editTitle}</p>
                  <p className="mb-1 text-center text-base text-muted-foreground">{t.changeEmail.currentEmail}</p>
                  <p className="mb-5 truncate text-center text-base font-semibold text-foreground">
                    {userEmail}
                  </p>

                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && saveEmail()}
                    placeholder={t.changeEmail.newEmailPlaceholder}
                    autoFocus
                    className={`w-full rounded-xl border bg-background px-4 py-3 text-center text-base text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary ${
                      newEmailInvalid
                        ? "border-destructive focus:ring-destructive"
                        : "border-border"
                    }`}
                  />
                  {newEmailInvalid && (
                    <p className="mt-1.5 text-center text-base leading-tight text-destructive">{t.changeEmail.emailInvalid}</p>
                  )}

                  <button
                    onClick={saveEmail}
                    className="mt-4 min-h-12 w-full rounded-xl bg-primary px-4 py-3 text-base font-bold text-primary-foreground active:scale-95 active:opacity-90"
                  >
                    {t.changeEmail.save}
                  </button>
                  <button
                    onClick={closeCorrection}
                    className="mt-2 min-h-12 w-full text-center text-base text-muted-foreground/60 active:opacity-70"
                  >
                    {t.changeEmail.cancel}
                  </button>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        className="relative z-10 my-auto flex w-full max-w-md flex-col items-center gap-5 short:gap-3 compact:gap-2"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        {/* Personalised greeting */}
        <motion.div
          className="text-center"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.4 }}
        >
          <h2 className="text-3xl font-bold leading-tight text-foreground">{t.result.forYou(userName)}</h2>
        </motion.div>

        {/* Product card */}
        <motion.div
          className="gradient-card shadow-card w-full overflow-hidden rounded-3xl border border-border"
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.45, duration: 0.5, ease: "easeOut" }}
        >
          <div className="relative flex h-80 items-center justify-center overflow-hidden bg-white short:h-52 compact:h-32">
            {product.image && !imgError ? (
              <img
                src={kioskPhoto(product.image)}
                alt={product.name}
                className="h-full w-full object-contain p-3"
                onError={() => setImgError(true)}
              />
            ) : (
              <span className="text-base font-medium text-slate-600">{t.result.productImageAlt}</span>
            )}
          </div>

          <div className="p-5">
            <h3 className="text-balance text-2xl font-bold leading-snug text-foreground">{product.name}</h3>
            <p className="mt-1 text-base text-muted-foreground line-clamp-3 short:line-clamp-2">{product.description}</p>
            <p className="mt-2 text-base text-foreground">
              {reasons.length > 0 ? (
                <>{t.result.because} <strong>{reasons.map((tag) => t.categories[tag] ?? tag).join(", ")}</strong></>
              ) : t.result.noneMatched}
            </p>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="text-3xl font-bold text-foreground">{product.price}</span>
              {discount > 0 && (
                <span className="text-lg text-foreground"><strong>−{discount}%</strong> {t.result.withCode}</span>
              )}
            </div>
          </div>
        </motion.div>

        {/* ── Email reminder (5-tap secret) ───────────────────────────────────────────────────── */}
        <motion.div
          className="w-full"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7, duration: 0.4 }}
          onClick={onEmailTap}
        >
          <div
            className="w-full cursor-default select-none rounded-2xl px-4 py-3.5 relative overflow-hidden"
            style={{
              background: "linear-gradient(135deg, hsl(var(--card)) 0%, hsl(var(--secondary)/0.6) 100%)",
              border: "1px solid hsl(var(--primary)/0.25)",
              boxShadow: "0 0 0 1px hsl(var(--primary)/0.08) inset, 0 2px 12px hsl(var(--primary)/0.06)",
            }}
          >
            {/* Subtle glow accent */}
            <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-20"
              style={{ background: "radial-gradient(circle, hsl(var(--primary)) 0%, transparent 70%)" }} />

            <div className="flex items-center gap-3">
              {/* Icon */}
              <div className="flex-shrink-0 flex h-9 w-9 items-center justify-center rounded-xl"
                style={{ background: "hsl(var(--primary)/0.12)", border: "1px solid hsl(var(--primary)/0.2)" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                  stroke="hsl(var(--primary))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
              </div>

              {/* Text */}
              <div className="flex-1 min-w-0">
                <p className="mb-0.5 text-base text-muted-foreground">
                  {t.result.sendsTo(itemsText)}
                </p>
                <p className="text-base [overflow-wrap:anywhere] font-bold leading-snug sm:text-lg text-foreground">{userEmail}</p>
              </div>

              {/* Check badge */}
              <div className="flex-shrink-0 flex h-6 w-6 items-center justify-center rounded-full"
                style={{ background: "hsl(142,76%,36%/0.15)", border: "1px solid hsl(142,76%,36%/0.3)" }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
                  stroke="hsl(142,76%,50%)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
            </div>
          </div>

          <p className="mt-2 text-center text-base text-muted-foreground">
            {t.result.wrongEmail}
          </p>
        </motion.div>

        {/* CTA — sticky: always on screen, whatever the screen height */}
        <div className="sticky bottom-0 z-20 -mx-6 w-[calc(100%+3rem)] short:bg-gradient-to-t from-background via-background/90 to-transparent px-6 pb-2 pt-4">
        <motion.button
          onClick={claim}
          disabled={claiming}
          aria-busy={claiming}
          aria-label={cta}
          className="kiosk-cta flex w-full items-center justify-center rounded-2xl px-8 py-5 text-2xl font-bold text-white active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed"
          whileTap={{ scale: claiming ? 1 : 0.97 }}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.85, duration: 0.4 }}
        >
          {claiming ? (
            <span
              className="h-6 w-6 animate-spin rounded-full border-[3px] border-primary-foreground/40 border-t-primary-foreground"
              aria-hidden="true"
            />
          ) : (
            cta
          )}
        </motion.button>
        {/* Claim error feedback — local validation OR backend error. Inside the sticky part: below it, it was off a short screen */}
        <AnimatePresence>
          {(claimError || invalidEmail) && (
            <motion.p
              className="mt-3 text-balance text-center text-base font-medium leading-tight text-red-400"
              initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            >
              {invalidEmail ? t.changeEmail.emailInvalid
              : t.changeEmail.connectionError}
            </motion.p>
          )}
        </AnimatePresence>
        </div>

      </motion.div>
    </div>
  );
};

export default MatchResult;
