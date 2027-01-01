# Changelog

All notable changes to Suaipe are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
versioning follows [SemVer](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased] — Pre-sale hardening pass

The app was attacked as every role (anonymous visitor, role-less account, `consulente`,
`consulente_responsabile`, `manager`), driven against a backend that misbehaves, and opened on every
iPad size in every language. What broke is fixed below; the full account is in
[`docs/qa/QA-REPORT.md`](docs/qa/QA-REPORT.md).

### ⚠ Operator action required — in this order

_The original live project: step 1 and, of step 2, `on-session-created` and `verify-pin` were done between 2026-12-23 and 2026-12-25; `relay-to-sheets` and steps 3 and 4 are open. **Do not run `supabase db push` on an existing
database before reading the warning in [`docs/deployment.md`](docs/deployment.md) §2.**_

1. **Apply `supabase/migrations/20261011000001_security_hardening.sql` (and the small
   `20261011000002_funnel_events_scope.sql` and the switch-off-by-default `20261011000003_mfa_gate_in_database.sql`)
   to the live database now** (`supabase db push`). Until it is applied, anyone holding the public anon key can delete every
   lead, forge discount codes and guess the staff PIN without limit.
   Then the three small ones of the external-review round, in name order: `20261119000001_storage_bucket_limits.sql`,
   `20261119000002_guides_need_a_staff_role.sql`, `20261119000003_funnel_time_and_login_lock_per_caller.sql` — all
   additive and idempotent; the previous front end keeps working with them. No Edge Function changed in that round.
   Then `20261223000001_reconcile_production_drift.sql`: **the live database has policies that let anybody rewrite the catalogue
   and the quiz cards, and that void the hardening above** — see Security.
   Then `20261224000001_one_email_per_lead.sql` — **before** step 2: the new e-mail function sends nothing without it.
   Then `20261225000001_resend_session_email.sql` (the *Resend e-mail* button needs it).
   Then `20261226000001_pin_counter_shared.sql` (before or after `verify-pin` is redeployed; both orders work).
2. **Redeploy the three Edge Functions:** `supabase functions deploy on-session-created verify-pin relay-to-sheets`.
3. Authentication → Providers → Email: turn **off** "Allow new users to sign up".
4. Check the secrets listed in [`docs/deployment.md`](docs/deployment.md) (`WEBHOOK_SECRET` is required;
   `STAFF_PIN` should have six digits or more).

### Review of 27 December 2026 (fourteen agents; [`docs/qa/REVISAO-14-AGENTES.md`](docs/qa/REVISAO-14-AGENTES.md), in Portuguese)

**To apply, after the steps above:** `20261227000001_review_of_27_december.sql` (safe to run twice, works with the previous front end), then redeploy
`on-session-created` and `relay-to-sheets` (`verify-pin` did not change). The dashboards of this version work without it.

- **Kiosk.** Hurried swipes no longer end on an empty screen. An address corrected while it is being checked is respected. A lead survives a full iPad, a clock
  that runs fast, a quota answer and a flood of requests. The staff's change of store reads that store's prices.
- **A new version reaches an iPad that is never closed**, while its attract screen is idle. A build without the Supabase settings stops instead of
  publishing a blank page; a rollback no longer leaves the staff area broken; each iPad downloads 2.8 MB instead of 8.1.
- **Staff areas tell the truth.** The database refuses a write without an error, only with zero rows: every save, toggle, order and deletion now checks. A guide
  that failed to load is never opened empty; undo and bulk actions stay with their store; an account without a role reads "No access". Log out works offline
  and ends this device's session only. Password recovery asks for the second factor. Looking at another store no longer moves the device's kiosk.
- **The validity of a code is 24 hours**, as the e-mail always said; the per-device setting is gone.
- **Database.** The history signs and dates its own entries; a used code cannot be un-used; the last manager cannot demote themselves; deleting a product
  clears its settings.
- **E-mail.** The code fits a phone; a failed read is retried instead of sending the wrong discount; a customer's name cannot carry a link; no barcode, no claim
  of encryption, and a link to the privacy notice in the customer's language.
- **Keys.** The guard sees through quotes; a test refuses a private key in any tracked file; `relay-to-sheets` checks the caller's role.
- About 1,200 lines and seven dependencies that nothing used are gone.

### Changed — the staff pages, one light look (rules: [`docs/design/staff`](docs/design/staff/README.md))
- `/manager`, `/stats`, `/consulente`, the sign-in and the password pages share one frame: Products · Customers · Stats · Guides · More, at the top on an iPad and at the bottom on
  a phone. The place is in the address, so Back and a reload stay where they were. The title is the filter ("Products in Milano", "Last 7 days").
- **Customers.** A code opens as a ticket that says Valid, Used, Expired or No code; "Mark as used" is only there. A manager sees all stores in one list.
- **Products.** Price, switch and discount are in the row or beside it. A paused product stays where it is, with Undo. All stores is the catalogue itself; archiving is in the product's form.
- **Stats opens on the last 7 days** (`?period=all` for everything), with one number first. The export says what it contains.
- **E-mail, quiz questions, guides.** Written beside what the reader sees; text that is not saved asks before it is left; one Save keeps every language that changed.
- The browser's own confirm boxes are gone: a question names the store, and only where there is no Undo.
- Nothing changed in the database, and the kiosk does not change by a pixel (a test compares it).

### Changed — the customer's e-mail
- A light page with the logo, in the colours of the app: greeting, product, the discount and its code, three steps, footer. About a quarter shorter; no emoji, no capitals, no
  repeated instructions. It says the discount that is in the code. The discount is for the recommended product only: "your match or any other" is gone from the five languages. Works without pictures and stays light in dark mode where the program allows it.
- **Manager → E-mail shows the real e-mail**, made by the same code that sends it (`supabase/functions/on-session-created/email.ts`), in the language chosen; before, it was a drawing with
  English words in every language.
- **A word from the store**: an optional text per language (opening hours, a thank-you). **To apply:** `20261230000001_email_note.sql`; until then the field is not shown.
- Order: the site (it holds the logo), the migration, then `supabase functions deploy on-session-created`.

### Added — "Vitrine", the redesigned kiosk (switched off)
- A new look for every customer screen, the notices and the staff overlay: one pale-blue building, another corner of it on every screen, and the eight glass topics standing in it. On the
  question cards they are alive (3D parts on a skeleton of springs, drawn with WebGL; a device that cannot do it shows the still picture). The logo is small; large only on the locked kiosk.
  Same flow, same data, same guarantees. Rules, pictures and 3D sources: [`docs/design/vitrine`](docs/design/vitrine/README.md). Reduce Motion is honoured.
- One spacing system on every customer screen, in both looks: messages that fell under the edge of an iPad mini on its side, buttons over the line beside them, texts under 16 px.
- **Off everywhere** until `VITE_KIOSK_V2_STORES` names a store (or `all`); opening the kiosk once with `?ui=2` / `?ui=1` tries it or backs out of it on one iPad (`?ui=0` forgets the choice).
- In the new look a store without discounts never mentions a code, not even on the welcome form.
- The browser suites run on either look (`E2E_LOOK=2`); `e2e/kiosk-vitrine.spec.ts` covers what only the new one has.

### Fixed — what only Safari on the iPad showed
- The kiosk is now also played in **real iPadOS Safari** (Apple's simulator on a GitHub Mac, `e2e/ipad/`): both looks, portrait and landscape, finger and
  buttons, the connection lost at the last tap, `?ui=2`. It found four faults of the new look that no other browser shows: the form's white card not painted,
  a grey box around the glass buttons, the quiz objects' shadow cut in a straight line, and a dark band under Safari's toolbar.
- Opened in Safari instead of from the home screen, the bars take 86 px: on an iPad mini and a 10.2" iPad in portrait the form's card hid the line above it (and part of
  the title), and the product or the envelope touched the text. These heights have sizes of their own now, and `e2e/kiosk-legible.spec.ts` checks that no word
  lies under a card or across a product, in 20 screen sizes and 5 languages. The next screens' pictures are fetched while the kiosk waits.

### Fixed
- **A swipe could be lost** (both looks): when the iPad was stuck for a moment and the whole gesture fell between two painted frames, the drag library never saw it
  begin, and the customer who had pushed the card saw nothing happen. `useSwipeAnswer` follows the same finger from its first touch; one answer per gesture.
- **The privacy consent could be ticked by a tap meant for the screen before** (both looks): its box comes to stand where "Tap to start" was, or passes under the finger while the form slides
  in. An empty form takes no consent in its first second and a half.
- **The idle kiosk could skip a refresh** (both looks): when the catalogue had taken more than a second to load, the re-read due after five minutes waited until the tenth.
- Hurrying through the screens could keep three music tracks open at once; one at most now fades out behind the current one (iOS allows few audio contexts).

### Changed — the kiosk only promises what it delivers
- The result screen no longer shows a match percentage, stars, "VIP", a manual or a video that does not exist: it says why (the topics the visitor said yes to)
  and lists exactly what the e-mail will carry for that product in that store (`src/lib/offer.ts`). A store discount of 0 % is respected instead of
  becoming the default 5 %. Texts rewritten in the five languages; the unsubscribe link that never existed is no longer promised.
- The question card shares the height with the answer buttons: on an iPad mini in landscape it used to cover half of both.
- **Product photos keep their transparent background.** Uploads were saved as JPEG, which turned it black; a cut-out is now stored as a trimmed PNG,
  and the ten bundled photos have trimmed copies for the kiosk. The e-mail shows the whole product instead of cropping it
  (needs `supabase functions deploy on-session-created`).

### Security
- **Staff-PIN guesses can no longer slip past the limit by arriving together.** The database counted the failures before writing its own: of 80
  guesses fired at the same instant on a test server, up to 79 were evaluated with a limit of 20. They now queue (`20261226000001`).
- **A restart of `verify-pin` no longer forgets the failed attempts.** With the `STAFF_PIN` secret set they were counted only in the function's memory;
  they now go to the same database counter as every other guess. The function has tests that run its real source (`verifyPin.test.ts`).
- **A lead's date can no longer be chosen by the browser.** Every limit counts recent rows, so a lead dated two days ago escaped all of
  them: anyone with the public key could have flooded somebody's inbox from our sender. The insert policy now requires the server's clock.
- **The live database had drifted from this repository.** Read for the first time on 2026-12-23, it had nine permissive policies
  that no migration leaves behind: anyone with the public key could rewrite the products, the quiz cards and the global status;
  any signed-in account read every lead; a second INSERT policy voided the hardened one. `20261223000001` removes them, restores the
  missing trigger, checks and index, and warns if another open policy is hiding. The database suite now also runs on a replica of
  that drift and fails if one policy is left over.
- `react-router` 7: its two advisories (one now rated high) are gone — `npm audit --omit=dev` reports 0 vulnerabilities.
- `purge_sessions_older_than` was executable by anonymous visitors, had no authorisation and always
  deleted every store's leads. It is now `manager` (any store) or store responsible (own store only).
- `quiz_sessions` INSERT accepted any column from the browser (a 90 % discount, a ready-made code,
  `code_redeemed`, megabytes of text). Server-owned columns must now arrive untouched, the consent
  record is required, the rest is bounded.
- The e-mail's discount, product, price, image and video come from the database, not from the row the
  browser wrote — a forged row can no longer be e-mailed from our sender to any address.
- Staff PIN lockout is keyed on what the gateway saw (not on arguments the caller chooses), no longer
  crashes, has a global ceiling, and the two weaker overloads are gone.
- The 1-e-mail-per-hour limit is case-insensitive and there is a global ceiling on inserts;
  `check_email_cooldown` can no longer be used to lock an address out of the kiosk.
- The audit log rejects entries written in someone else's name; the login-attempt helpers cannot be
  flooded; funnel events are readable by managers and the store's own responsible only.
- CSV exports (Sessions, Stats, audit log) defuse spreadsheet formulas; the Google Sheets relay does
  the same for values that begin with `= + - @`.
- The service worker no longer caches customer or staff REST responses — only the four public
  catalogue tables.
- **Review of the external audit branch (`fix/security-and-release-hardening`)** — every finding was re-checked against this
  branch (`docs/qa/REVISAO-BRANCH-GPT.md`); what was valid is fixed:
  - the build and the app refuse a service-role JWT, a `sb_secret_…` key or an `sbp_…` token in
    `VITE_SUPABASE_PUBLISHABLE_KEY` (it would be inlined into the bundle);
  - opening the kiosk page signs out any staff session left in the browser (Back button, an abandoned login step);
  - funnel events carry the database clock — anyone with the anon key could insert a `claimed` event dated 40 days ago;
  - fabricated login failures no longer lock a staff member out of the sign-in form: attempts are counted per
    (address, caller), the caller being a hash of the address the gateway saw;
  - the training guides need a `store_roles` row (they were readable by any authenticated user), and no API role may
    CREATE in the `public` schema;
  - the public image bucket accepts only JPEG/PNG/WebP up to 5 MiB, server-side;
  - the error monitor (Sentry) reports errors only, scrubbed of e-mail addresses, query strings and user data; replay and
    tracing are off unless `VITE_SENTRY_REPLAY=true`;
  - CI: a read-only workflow token and every action pinned to a verified commit.

### Fixed
- **"Last 7 days" and "Today" in `/stats` show the real days again.** With a date filter on, the days outside it dropped to zero although the page says
  the chart ignores the filter; and the chart split days at UTC midnight, so an evening claim in Rio landed on the next day.
- **A customer who claimed while the network was down no longer counts as one who walked away.** The lead waited on the iPad and arrived later, but
  its `claimed` step was never recorded: "Not claimed" in `/manager` and the claim rate in `/stats` came out worse than the truth. The visit now travels
  with the waiting lead and its funnel is completed on delivery. Every funnel step also gets three attempts instead of one.
- **One lead, one e-mail, one code.** Two deliveries of the same event, or two leads of one person in the same second, could send two
  e-mails with two codes, only one of which staff could find. The database now reserves the e-mail under a lock and always hands back
  the code already stored; a refusal by the provider releases it, a crash frees it after 5 minutes.
- **The match e-mail speaks one language.** English, Portuguese, Spanish and French customers still read Italian in the greeting, the match badge,
  the video box, the "sent to" line and the title.
- **A database built from the migrations could not serve a kiosk:** `product_settings.image_url` / `video_url` existed only in the live
  database, so the first query failed and a new installation recommended the bundled demo products for ever.
- **Kiosk — a lead was lost when the backend did not answer.** The claim gave up after three attempts and asked a customer who
  was about to leave to try again; offline, the button was disabled. The lead is now kept on the iPad and delivered by
  itself (start-up, network back, every minute; 7 days at most, deleted on delivery), the success screen says the e-mail
  follows, and the customer waits for one timeout instead of three. The staff overlay shows how many are waiting; the privacy
  notice says so in all five languages.
- **Kiosk — an iPad restarted without a network fell back to the bundled demo products** when its cached catalogue was older
  than 5 minutes; those customers would never have got an e-mail. The real catalogue is now used for up to 7 days.
- Kiosk — the music fades out between screens instead of being cut (the fade never ran), and a refused audio start is no
  longer an uncaught exception.
- **Kiosk — the form could offer the previous person's name and address** (browser autofill on a shared iPad): it no longer
  asks the browser to remember or suggest anything. The consent box is large enough for a finger, and the fields have names
  for screen readers.
- **Kiosk — a staff PIN longer than four digits could not be typed.** The deployment guide asks for six or more, but the
  three keypads sent the PIN at the fourth digit. One shared keypad now takes 4–12 digits and is confirmed with ✓; without
  a connection it says so instead of "wrong PIN".
- **Kiosk — a half-answered refresh wiped the catalogue.** A failing `custom_products` request was cached
  and applied as an empty catalogue. Any incomplete read now keeps what is in use; the cache is
  shape-checked.
- **Kiosk — edits in `/manager` never reached an iPad that stays on.** Catalogue, store settings and
  quiz cards are re-read when the kiosk is idle on the attract screen (5 min), wakes, reconnects or
  restarts — never under a customer mid-visit.
- **Kiosk — a lost response stored (and e-mailed) the lead twice.** The claim carries one
  client-generated id per visit; a unique violation counts as success. Each attempt is abandoned
  after 12 s, so a request that never answers no longer freezes the result screen.
- **Kiosk — a corrected e-mail address was reported as stored but kept the wrong one.** The claim id is per visit and a
  unique violation counts as success, so claiming again with a corrected address hit the first row. The id is now tied to the
  normalised address.
- **Kiosk — an abandoned welcome form kept a customer's name and address on screen for the next person.** The 90 s
  walk-away reset now watches the welcome screen too.
- **Manager — an image that could not be decoded was uploaded as it was**, under a `.jpg` name. Uploads now fail closed:
  type, size, real file header, pixel bomb, decode time and re-encoding are checked and the form says what is wrong.
- **Stats / Manager — a lead that arrived while a multi-page read was under way was counted twice** in the totals and in
  the CSV.
- **Kiosk — START could spin forever.** The cooldown pre-check times out after 6 s; a kiosk with no
  store says so when START is pressed, not after the quiz.
- **Kiosk — the result and success screens clipped on an iPad Pro 11" / iPad mini in landscape**
  and on phones, hiding the "I want it!" button. The screens scroll inside themselves and compact
  on short displays.
- **Kiosk — names:** curly apostrophes (`D’Angelo`) and combining marks are kept (stored as NFC);
  e-mail addresses are limited to RFC 5321 lengths; one validator for the whole app.
- `<html lang>` follows the customer's language (screen readers used an Italian voice for everything).
- The SVG ring no longer logs `<circle> attribute r: undefined`.
- The consultant guide's YouTube video was blocked by the Content-Security-Policy (no `frame-src`).
- **Manager / Stats — every total, KPI and "full" export was cut at 1000 rows** (PostgREST's page size);
  they now read page by page, and Stats says when its 50 000-row safety cap is reached.
- The Stats funnel and claim rate ignored the selected store and dates.
- The Sessions status filter (sent / processing / no e-mail / failed) was applied to the 20 rows on the
  page only; it is now a database filter and the pager agrees with it.
- Search text containing `( ) , "` no longer breaks the query and blanks the list.
- Product names come from the name saved with the lead (and the live catalogue) instead of the bundled
  demo catalogue; date filters use the viewer's local days; the price CSV round-trips (`€64,00`).
- "No match" (an unexplained funnel number) is now "Not claimed", with a tooltip; the Manager header
  names the active tab; the Failed counter agrees with the "Processing" window.
- `ResetPassword` was in Italian although the staff UI is English-only (ADR 006).
- Leftovers of the rebrand: the footers read "© 2026 Suaipe · Suaipe" (kiosk) and "Suaipe · Analytics · Suaipe" (staff).
- The migration chain applies to an **empty** database (`20260507000002` failed on a fresh project).

### Added
- **Resend an e-mail that failed** (`/manager` → Sessions & Codes). When the provider refused a lead's e-mail the customer left with nothing and
  staff could only read FAILED. The button repeats the webhook's call from inside the database (no secret reaches the browser), waits until the
  provider has accepted it, and says why when it cannot send. Same code, never two e-mails; a store responsible reaches their own store only.
- **Kiosk — "Did you mean marco@gmail.com?"** A mistyped address is a lead nobody can reach. The welcome form recognises the
  usual slips (`gmial.com`, `.con`, `gmail.it`, `@icloud`) and asks once; pressing START again keeps the address. While it is
  typed, the common endings of the customer's language are one tap away.
- *Backend health* workflow: reads the live quiz cards three times a day, as a kiosk would, and fails (GitHub e-mails the
  owner) when a paused project, a rotated key or a broken policy gets in the way. Needs two repository variables.
- **The second factor in the database** — migration `20261011000003`: restrictive RLS policies and a check in every
  staff-only RPC require an `aal2` token. Behind a switch (`app_config.require_mfa`) that ships **off**, so applying it
  changes nothing; `UPDATE public.app_config SET value = 'on' …` enforces it once every staff account has an
  authenticator (`docs/deployment.md` step 8). Without it, a staff *password* alone could read every lead through the
  REST API.
- **Test suites:** 363 unit tests · 92 browser tests (kiosk resilience, layout in 5 languages × 8
  screens, seeded chaos and a soak run, staff areas against 2 500 leads) · 188 database checks that
  attack the schema as every role (125 of them run again with the second factor enforced, and again on a drifted database). `npm run test:e2e`, `test:e2e:smoke`, `test:e2e:resilience`,
  `test:sql`; CI runs them (the resilience job is advisory). See `supabase/tests/README.md`.
- `VITE_STORES` — define your own stores at build time (one line of JSON) instead of editing code.
- `VITE_PRIVACY_CONTROLLER` / `VITE_PRIVACY_EMAIL` — the GDPR notice names the company that operates the kiosks and a
  contact it reads (it said "Suaipe" / `privacy@suaipe.app` in five hard-coded translations); `EMAIL_REPLY_TO` for the
  e-mail's Reply-To (it was hard-coded to the product's own domain).
- `VITE_PRIVACY_SHEETS` — the GDPR notice names the Google Sheets customer list (and Sentry, when a DSN is set) in all five
  languages; set it to `false` only when the Sheets relay is off.
- `docs/qa/REVISAO-BRANCH-GPT.md` — the review of the external audit branch: finding by finding, what was adopted, what was
  not and why, and the prioritised backlog.
- `docs/deployment.md` — the go-live checklist; `npm run docs:screenshots` regenerates the screenshots
  from the running app with neutral sample data.

### Changed
- **A code counts as valid for 24 hours from its e-mail**, as the e-mail says — not from the quiz. A code sent hours late was shown to staff as expired too early.
- README rewritten for the Suaipe brand; the old WebiMatch screenshots are gone — `docs/screenshots/`
  and `public/screenshots/` hold the current app. `public/manifest.json` points at them.
- Sentry no longer records sessions or performance (see above); `.env.example` and `docs/deployment.md` say so.
- The database test runner now fails when a statement of a suite errors out, instead of letting its check vanish from the count.
- Capacitor app id/name and the default e-mail footer no longer carry the previous brand or a personal name.
- `tailwindcss-animate` and `@capacitor/cli` moved to `devDependencies`.

---

## [2.0.1] — 2026-06-04 — Promote Suaipe to `main`

`main` was kept on the historical Webi-Match v1.7.2 commit as a safety
fallback while 2.0.0 was being validated on the rebrand branch. This
release fast-forwards `main` to the rebranded code and
preserves the original production tip on a dedicated `webi-match`
branch for rollback.

### Topology
- New branch **`webi-match`** snapshots the pre-rebrand production tip
  (`dab4d2b`, Webi-Match v1.7.2). Treat it as a read-only safety net.
- `main` now contains the Suaipe code — Vercel production deploys from
  this commit.
- Brand assets, palette, logo, and discount-code prefix (`SUP-`)
  unchanged from 2.0.0; this release is the promotion event, not a new
  code change.

### Operator action required (post-merge)
- Redeploy the `on-session-created` Edge Function from `main` so new
  emails carry the `SUP-` prefix.
- Ensure `SENTRY_ORG` / `SENTRY_PROJECT` in Vercel env vars match the
  Sentry project slug (rename Sentry project to `suaipe` if desired).

---

## [2.0.0] — 2026-06-03 — Rebrand to **Suaipe**

Independent product identity, fully decoupled from any prior employer
branding. Everything user-facing has been replaced; runtime behaviour,
data model, security posture and feature set are unchanged.

### Brand identity
- **Name:** Webi-Match → **Suaipe**. Package, manifest, HTML title,
  apple-mobile-web-app-title, OG/Twitter cards, every README and ADR.
- **Palette:** Webidoo orange (`hsl(27,92%,55%)` + `hsl(16,100%,50%)`
  gradient) → **electric blue → cyan** (`hsl(217,91%,60%)` →
  `hsl(188,86%,53%)`) on deep navy. Success/CTA accent is now mint
  (`hsl(168,76%,52%)`). All ~150 colour hardcodes rewritten across the
  attract / welcome / quiz / result / success / manager screens, the
  three animated background components, the confetti palette, the
  shadow-glow utility and the email-template preview. CSS variables in
  `src/index.css` are the single source of truth and cascade through
  every `bg-primary` / `text-primary` / `gradient-primary` usage.
- **Logo:** new `<SuaipeLogo>` inline SVG component (electric-blue → cyan
  gradient on a stylised "S" with soft glow) replaces the legacy
  webidoo-logo.webp in the attract / welcome / kiosk-lock screens. The
  raster asset has been removed.
- **Social preview:** `docs/socialpreview.png` regenerated in the new
  palette.
- **Email/contact domains:** `@webidoo.com` → `@suaipe.app` (sender
  fallback, privacy-notice contact). SECURITY.md disclosure email
  routed to the maintainer's personal address.
- **Email discount-code prefix:** `WEBI-XXXXXXXXNN` → `SUP-XXXXXXXXNN`
  (purely cosmetic — same generation algorithm, same DB shape).

### Migration note
- Existing data referencing the old discount-code prefix (`WEBI-…`) is
  still valid and redeemable; only newly-issued codes use the `SUP-`
  prefix.
- The legacy `src/assets/webidoo-logo.webp` asset has been deleted from
  the bundle.
- `src/assets/webidoo-envelope.png` (already orphaned) cleaned up.

---

For the full pre-rebrand history (1.x — Webi-Match era), see the
[`webi-match`](../../tree/webi-match) branch which preserves the
original `CHANGELOG.md` intact at `dab4d2b` (Webi-Match v1.7.2). It is
kept as a read-only rollback snapshot and intentionally not merged
into `main`.
