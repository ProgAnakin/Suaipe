# CLAUDE.md — Suaipe

Onboarding + working notes for AI agents (and humans) on this repo. Read this
first; it captures the architecture and the **non-obvious gotchas** that aren't
visible from any single file.

## What this is

**Suaipe** — an iPad-first, PWA **product-discovery kiosk** for physical retail.
A customer answers **8 Tinder-style swipe questions**, a matching algorithm
recommends **one product**, generates a **unique discount code**, and emails a
**personalised, multilingual** follow-up. Business goal: **first-party,
GDPR-consented lead capture + in-store conversion**, across **multiple stores**.

Author: Costanzo Annichini (solo). In production on iPad across 4 stores.

## Tech stack

React 18 + TypeScript · Vite/SWC · Tailwind + shadcn/ui · Framer Motion ·
React Query · React Router · Supabase (Postgres + RLS + Edge Functions +
Storage + Realtime) · Brevo (email) · Google Sheets (CRM relay) · Sentry · PWA
(vite-plugin-pwa/Workbox) · Capacitor (iOS/Android) · Vitest + Playwright (WebKit/iPad).

## Customer flow (`src/pages/Index.tsx` is the orchestrator)

`splash`(attract) → `welcome`(language + nome/cognome/email + GDPR consent) →
`[loading_quiz]` → `quiz`(8 swipes) → `result`(product + match% + claim) →
`success`. The result names the product, the topics it shares with the visitor's yes answers and what the e-mail really carries (`src/lib/offer.ts`) — no
match %, stars or items the e-mail does not contain. Inactivity reset (45 s on the quiz, 90 s on the result **and the welcome form** — a customer's name and
address must not stay typed into an unattended iPad; then a 10 s countdown). Restart wipes the previous
visitor's cooldown marker and the claim identity.

- **Claim** = INSERT into `quiz_sessions` (with product snapshot + `consent_given_at`),
  3× retry w/ backoff, each attempt abandoned after 12 s. The row carries one
  client-generated `id` per visit and `23505` (unique violation) counts as success, so a
  retry after a *lost* response cannot store/e-mail the lead twice. The id is tied to the normalised e-mail
  (`src/lib/claimIdentity.ts`): a visitor who corrects the address gets a NEW id — otherwise the second claim would hit the
  first row and be reported as stored with the wrong address. When **nobody answers** (`submitClaim` → `unreachable`: offline,
  timeout, 5xx) the lead goes to the on-device outbox (`src/lib/claimOutbox.ts`, 7 days, deleted on delivery) and
  `useClaimOutbox` delivers it later; a **refusal** (4xx) is shown to the customer and never queued. A DB webhook then
  fires `on-session-created` to send the email.
- The consent cannot be ticked on an empty form in its first 1.5 s (`useWelcomeForm`): a second tap on "Tap to start" lands on the box.
- Hard guard: no (or an unknown) `store_id` configured → START is refused on the welcome
  screen and the claim is aborted (protects per-store analytics).
- Funnel events (`src/lib/funnel.ts`): `quiz_started → result_shown → claimed`, never blocking, three attempts each, one row per (visit, step) in the
  database. A lead that waited in the outbox carries its visit's `funnelKey`: its whole funnel is recorded **on delivery**, for the lead's own store.
- **Startup data** (catalogue, store settings, quiz cards) is read at load and **re-read**
  when the kiosk idles on the attract screen (5 min), wakes, reconnects or restarts — never
  swapped under a customer mid-visit. A half-answered refresh keeps what is in use
  (`fetchStartupSnapshot` returns `null`) instead of caching an empty catalogue.

## Matching algorithm (`src/data/products.ts` → `getMatchedProduct`)

8 fixed tags: `audio, productivity, recovery, sport, style, tech, travel, wellness`.
Each quiz question maps to one tag; a "yes" activates that tag. Each product has
~3 tags. Score = overlap count; ties broken **randomly**. `matchPercent =
round(score / product.tags.length * 100)`, clamped to **[45, 98]**. Covered by
unit tests — don't change behaviour without updating `src/__tests__/getMatchedProduct.test.ts`.

**Two looks.** The redesigned kiosk ("Vitrine", `src/components/kiosk/`, rules + 3D sources in `docs/design/vitrine/`: one pale building behind every screen, `Building.tsx`, the glass topics standing in it, `Standing.tsx`, and alive on the quiz cards, `LiveIcon.tsx`; the logo is large only on the locked kiosk) is OFF unless
`VITE_KIOSK_V2_STORES` names the store or the device was opened once with `?ui=2` (kept in `localStorage.wb_ui`; `src/lib/kioskLook.ts`). `Index.tsx` picks the screens; hooks and data are
shared, so a change of behaviour goes into the hooks and a change of appearance into both sets of screens until the old one is removed.

## Admin areas (lazy-loaded, never in the kiosk bundle)

- **`/manager`** — no login of its own: it sends anyone who is not signed in **and** at
  TOTP level `aal2` to `/stats`. One bar for every staff page (`src/components/staff/StaffShell.tsx`): **Products · Customers · Stats · Guides · More**
  (Quiz questions, E-mail, Staff, History); the place is in the address (`/manager?p=customers`). The title of Products picks a store or **All stores** (the catalogue itself).
  Role-gated: `manager` sees everything; `consulente_responsabile` is locked to its own store and has History in place of More.
- **`/stats`** — login + TOTP MFA (an account with no factor is walked through enrolment).
  Sign-ups per day, stores, products, where people stop, hours, match, GDPR CSV export. **Opens on the last 7 days** (`?period=all` = everything).
- **How they look**: one light look for all of them, `src/staff.css` + `src/components/staff/`, in force only while an element with class `.staff` is in the document —
  the kiosk does not change by a pixel (`e2e/staff-frame.spec.ts` compares it). Rules, tokens and parts: `docs/design/staff/README.md`. No `window.confirm`: `useAsk`.
- **`/consulente`** — login + TOTP + role. Read-only product training guides (IT/EN).
- MFA is enforced in the **UI**, and in the **database** behind a switch that ships OFF
  (`app_config.require_mfa`, migration `20261011000003`; `docs/server-hardening.md` §A, `docs/deployment.md` step 8).
- Opening the kiosk page (`/`) **always ends any staff session** left in that browser (`src/lib/staffSession.ts`, scope `local`):
  a Back button or an abandoned login step must not hand the next customer a signed-in tab.
- Staff entry on the kiosk: **6-tap the logo** or tap the **store badge** →
  `AdminPinOverlay` (PIN, 4–12 digits confirmed with ✓ — the one `PinPad.tsx`, never auto-submitted → store selection + nav to /stats, /consulente + kiosk toggle).

## Database (Supabase, RLS fail-closed on every table)

Key tables: `quiz_sessions` (leads + codes + PII), `quiz_funnel_events`,
`product_settings` (per-store overrides: active/price/image/video/discount/FAQ),
`custom_products` (**the live catalog**), `product_global_status`, `quiz_cards`
(per-language questions), `email_template` (per-language email content),
`product_guides` (training), `store_roles`, `manager_audit_log`,
`admin_access_log`, `app_config` (bcrypt PIN hash).

Roles: `manager` / `consulente_responsabile` / `consulente`. RPCs are
`SECURITY DEFINER`: `verify_staff_pin`, `check_email_cooldown`,
`check_login_rate_limit`/`record_login_attempt`, `get_my_store_role`,
`mark_code_redeemed`, `resend_session_email` (repeats the INSERT webhook for one lead, reading URL + secret from the trigger), `purge_sessions_older_than`, `purge_audit_log_older_than`,
`*_store_roles_admin`.

## Edge Functions (`supabase/functions/`, Deno)

- **`on-session-created`** — DB webhook on `quiz_sessions` INSERT. Generates code
  `SUP-XXXXXXXX##` (## = the store's configured discount, **read from the DB**, clamped
  0–99), asks the database for permission to send (`begin_session_email`: one lead, one e-mail, one code), builds the HTML email in the customer's language, sends via Brevo, relays to
  Google Sheets. Gated by `WEBHOOK_SECRET` (**required** — unset = every call rejected)
  + a `store_id` shape check. Product name/price/image/video also come from the DB —
  the inserted row is written by a public client and is never trusted. **Rate limit:
  1 email/hour per address**, case-insensitive, decided by the same RPC under a lock. Reads the editable `email_template` row
  **at send time**.
- **`verify-pin`** — staff PIN, constant-time compare. Every attempt is counted in the database (`admin_access_log`: 3/device in 2 min, 10/address in
  10 min, 20 from anywhere in 5 min), whether the secret (`record_staff_pin_attempt`, service_role only) or the bcrypt hash (`verify_staff_pin`) decides;
  an in-memory lockout stands in front of it. An attempt that cannot be counted is refused. The address is what the platform saw, never the client's header.
- **`relay-to-sheets`** — server-side proxy that keeps the Sheets webhook URL off the
  client (signed-in staff only; nothing in the app calls it today).

## ⚠️ Non-obvious gotchas (read before changing things)

1. **The real catalog is the `custom_products` DB table (per active status), not
   `src/data/products.ts`.** That array is a bundled fallback / test fixture only.
   The kiosk loads catalog + quiz cards from Supabase (stale-while-revalidate cache,
   10s fallback timeout).
2. **Edge Functions do NOT auto-deploy.** Only the frontend auto-deploys (Vercel,
   on push to **`main`**). After editing `supabase/functions/*`, redeploy manually:
   `supabase functions deploy <name>`.
3. **Migrations are applied manually** to Supabase (CLI `supabase db push` or the
   SQL editor) — they don't run themselves on push. **The live database drifted once** (nine stray policies, two columns nobody had
   written down — `20261223000001`; reconciled and applied on 2026-12-23): never change it in the dashboard, and never assume it matches the files. **`db push` on it would replay
   the catalogue reset** — its first 55 migrations are not in the CLI's history (`docs/deployment.md` §2). Permissive policies are
   OR-ed: one leftover `USING (true)` voids the rest.
4. **Production = `main`.** Dev branches: `claude/*`, `feat/*`, `fix/*` (CI runs on these).
5. **Email content is DB-driven** (`email_template`, one row per language). Editing
   it in Manager → More → E-mail changes the **next** email immediately — no redeploy. Code
   holds only fallback defaults (`EmailTemplateTab.tsx` + `on-session-created`).
   In the UI: "Sender" = `sender_name`; "Signature" = `footer_store_name`.
6. **PII is protected by access control, NOT app-layer encryption.** AES/email-hash
   scaffolding was removed in migration `20260530000001` (see ADR 003). `email/nome/
   cognome` are plaintext, readable only by role-scoped authenticated staff.
7. **i18n**: 5 languages (it/en/pt/es/fr); **Italian is authoritative/fallback**.
   `src/i18n/translations.ts`. Quiz cards + email templates are also per-language in the DB.
8. **Store ids** (`src/data/stores.ts`; the edge fn validates the slug shape, not a
   fixed list): `rio-de-janeiro`, `lisboa`, `dublino`, `milano`. Selected store
   persists in `localStorage.wb_store_id`. A deployment can define its own stores at build
   time with `VITE_STORES` (one line of JSON, see `.env.example`) — no code edit.
9. **Security headers / CSP** live in `vercel.json` (strict; scripts `'self'` only).
   A new third-party origin (embed, font, API) needs adding there — the YouTube embed was
   blocked once for want of `frame-src`. `src/__tests__/csp.test.ts` guards the policy.
10. **PostgREST returns at most 1000 rows per request.** Anything that totals, exports or
    paginates must read page by page (`src/lib/fetchAllPages.ts`) — KPIs and "full" CSVs
    used to freeze at 1000. Search terms go through `ilikeAny` (`postgrestFilter.ts`),
    dates through `dayRange.ts` (the viewer's local day, not UTC).
11. **Exports/relays are formula-safe.** Every CSV goes through `csvCell`/`toCsv`
    (`src/lib/csv.ts`); values sent to Google Sheets go through `sheetsSafe`
    (`supabase/functions/_shared/discountCode.ts`). A lead named `=HYPERLINK(...)` is
    public input.
12. **Never trust the `quiz_sessions` row.** It is inserted by the public anon key. The DB
    restricts what a browser may write (server-owned columns — `created_at` included, every limit counts by it — must arrive untouched) and
    the e-mail function re-reads everything it sends from the catalogue.
13. **`REVOKE … FROM anon` does nothing while the default `PUBLIC` EXECUTE grant exists.**
    A new `SECURITY DEFINER` function must `REVOKE ALL … FROM PUBLIC, anon` and `GRANT` to
    the roles that need it, check the caller's `store_roles` row inside, and get a case in
    `supabase/tests/security.sql`.
14. **The kiosk locks page scroll**, so a screen taller than the iPad is clipped, not
    scrollable. Result/Success scroll inside themselves (`my-auto`, sticky CTA) and compact
    with the `short:` Tailwind screen (`max-height: 900px`). `e2e/kiosk-layout.spec.ts`
    checks every screen at 8 sizes in 5 languages.
15. **A new staff-only `SECURITY DEFINER` function must call `PERFORM private.require_mfa();`** right after
    `BEGIN` (and a new staff-only table needs a `mfa_required_*` restrictive policy): `supabase/tests/mfa.sql`
    fails otherwise. Keep the kiosk's paths (claim insert, funnel insert, catalogue reads) ungated.
16. **Edge-function inline copies** (`genDiscountCode`, `clampDiscountPercent`,
    `sheetsSafe`, `escapeLike`, store-id regex) must equal `_shared/discountCode.ts` /
    `src/lib/validators.ts`; `src/__tests__/discountCode.test.ts` fails when they drift. `src/__tests__/onSessionCreated.test.ts` runs the
    real source of that function against stand-ins (database, Brevo) — extend it with every change.
    There is no Deno in this repo's dev setup, so `verifyPin.test.ts` does the same for `verify-pin`. `relayToSheets.test.ts` covers
    `relay-to-sheets`. `email.ts` is type-checked with the app; the three `index.ts` are not until deployed — keep changes small and re-read them.
17. **Uploads fail closed.** `src/lib/imageProcessing.ts` rejects (never falls back to the original) a file that is empty,
    over 5 MB, of another type than it claims (headers of PNG/GIF/JPEG/WebP are read), a pixel bomb (> 64 MP), slow to decode
    or not re-encodable; callers show the message. `prepareProductImage` keeps a cut-out transparent (trimmed PNG) and saves everything else as JPEG: the file
    extension tells the kiosk which one it is (`src/lib/productPhoto.ts`). The `product-images` bucket enforces 5 MiB + JPEG/PNG/WebP itself
    (migration `20261119000001`).
18. **The browser may hold only the public Supabase key.** `src/lib/publicKey.ts` refuses a service-role JWT, `sb_secret_…`
    or `sbp_…` at start-up AND at build time (a Vite plugin in `vite.config.ts`).
19. **Sentry is errors-only and scrubbed** (`src/lib/sentryScrub.ts`): no tracing, no replay unless `VITE_SENTRY_REPLAY=true`, no
    user data, URLs without query/fragment, e-mail addresses redacted. The GDPR notice names Sentry (when a DSN is set) and the
    Google Sheets copy (unless `VITE_PRIVACY_SHEETS=false`) — keep them in step with what is really enabled.
20. **The public surface cannot be turned against people.** Funnel events are stamped with the database clock; login-attempt
    counters are per (address, caller) — never count them per address alone (anyone with the anon key could lock a staff
    member out); training guides need a `store_roles` row; no API role has CREATE on `public`.

21. **An UPDATE or DELETE that Row-Level Security refuses returns NO error, only zero rows.** Every write of the staff areas ends in `.select("id")` and
    checks the rows; `e2e/manager-truth.spec.ts` holds a case per control. Keep a request counter ("latest answer wins") on every list with a filter.
22. **`src/components/manager/RoleGate.tsx` is the door** of /manager and /stats (role from `get_my_store_role`). The store viewed in /manager
    (`wb_manager_store`) is not the store of the device's kiosk (`wb_store_id`).
23. **A code is valid 24 h, one constant** (`CODE_TTL_MS`): the e-mail says so in five languages.
24. **The page reloads itself on the attract screen** when a new service worker took over (`src/hooks/useAppUpdate.ts`): a bad release reaches the shops in
    ~15 minutes. Never clear a kiosk's site data to update it — that deletes the leads waiting on it (`docs/runbook.md` §8).
25. **The e-mail is `supabase/functions/on-session-created/email.ts`**, one file with two readers: the function that sends it and the preview in Manager → E-mail. Keep it free of
    Deno, network and browser. `email_template.note` came with `20261230000001`: both readers work on a database without it (`select("*")`).

## Dev commands

```bash
npm run dev         # Vite dev server (http://localhost:8080)
npm run typecheck   # tsc --noEmit (tsconfig.app.json)
npm run lint        # eslint (2 known react-refresh warnings, 0 errors)
npm test            # vitest (469 unit tests)
npm run test:e2e    # Playwright — all projects (174 browser tests, in-memory backend; E2E_LOOK=2 = on the new look)
npm run test:e2e:smoke       # only the ipad-landscape smoke project (what CI requires)
npm run test:e2e:resilience  # kiosk resilience / layout / chaos + staff areas
# e2e/ipad/ = the kiosk in Safari on Apple's iPad Simulator (GitHub Mac, .github/workflows/ipad-simulator.yml, advisory; screenshots in the log and artifacts).
#   Rehearse on Chromium: build with VITE_SUPABASE_URL=http://127.0.0.1:4317, then `npx playwright test -c playwright.ipad.config.ts`
npm run test:sql    # migrations from zero + 235 checks (170 attacks, run with the 2nd factor off, on, and on a drifted database; 65 aal1/aal2) on a DISPOSABLE PostgreSQL
npm run docs:screenshots     # regenerate docs/screenshots from the running app (neutral sample data)
npm run docs:films           # the README's short films (docs/media) — needs ffmpeg
npm run docs:marketing       # the social-media pictures in it/en/pt (docs/marketing; words in kit/copy.js, pictures in kit/pieces.js)
npm run build       # production build (needs VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY)
```

Before pushing code changes, run **typecheck + lint + test + build** — that's what CI gates on.
Touching a policy, an RPC or a migration → also `npm run test:sql`. Touching the kiosk flow, a
layout or an admin tab → also the Playwright suites. The browser suites never talk to a real
Supabase: `e2e/support/mock-backend.ts` is a PostgREST/RPC/Edge-Function stand-in with fault
injection (HTTP errors, dropped connections, hangs, "lost response").

Slow machine? `E2E_TIMEOUT_SCALE=3` stretches every timeout of the specs, `E2E_REDUCED_MOTION=1` runs them with the
iPad's Reduce Motion setting on, `SOAK_VISITS=5` shortens the soak run — the advisory WebKit CI job uses all three.

Where WebKit cannot be installed, run the same suite on an installed Chromium:
`E2E_BROWSER=chromium CHROMIUM_PATH=/path/to/chromium npx playwright test` (the WebKit-only
pixel diffs are skipped; CI keeps WebKit, the engine the iPads use).

When piping a gate into `tail`/`head`, use `set -o pipefail` — otherwise a failing lint exits 0.

## Where things live

```
src/pages/            Index (kiosk), Manager, Stats, Consulente, ResetPassword, Privacy
src/components/        Attract/Welcome/Quiz/SwipeCard/MatchResult/Success + staff/ (frame + parts) manager/ stats/ consulente/
src/data/             products.ts (algorithm + fallback), questions.ts, quiz-cards.ts, stores.ts
src/hooks/            kiosk hooks (useWelcomeForm, useQuiz, useSwipeAnswer, useResultActions = the logic of the screens; wake lock, inactivity, kiosk mode, bg music, sound, …)
src/i18n/             translations.ts (5 langs) + LanguageContext
src/lib/              validators, csv, fetchAllPages, postgrestFilter, dayRange, withTimeout, imageProcessing,
                      startupCache, verifyStaffPin, haptic, clientId, claimIdentity, claimOutbox, submitClaim, offer (what may be promised), productPhoto, funnel, publicKey, sentryScrub, staffSession
supabase/functions/   on-session-created, verify-pin, relay-to-sheets, _shared/ (tested reference code)
supabase/migrations/  versioned SQL (RLS, RPCs, schema) — apply manually; must apply to an EMPTY database
supabase/tests/       run.sh + security.sql + supabase-shim.sql — the database attack suite
e2e/                  Playwright: support/ (mock backend, kiosk + staff drivers), kiosk-resilience, kiosk-layout,
                      kiosk-chaos (seeded random actions + soak), kiosk-vitrine + kiosk-legible (the new look; no word under a card or a product),
                      admin-areas + manager-truth + staff-frame (the staff pages), docs-screenshots;
                      ipad/ (its own config): real iPadOS Safari — it paints some CSS unlike WebKit on Linux, see docs/design/vitrine
docs/                 design/ (vitrine = the kiosk, staff = the staff pages) · deployment.md (go-live) · runbook.md · edge-functions.md · server-hardening.md · qa/ · adr/
video/                LinkedIn product film (Remotion) — ISOLATED project: own package.json/node_modules, never imported
                      by src/, excluded from the app's eslint. Real-app capture + synthesised soundtrack + AI-generated in-store
                      hand stills (hands only, tools/people); see video/README.md, ADR 007
```
