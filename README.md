<div align="center">

<a href="https://suaipe.vercel.app"><img src="docs/socialpreview.png" alt="Suaipe. Eight questions, one right product: an iPad kiosk that helps shoppers choose" width="100%"/></a>

<br/>

[![CI](https://github.com/ProgAnakin/Suaipe/actions/workflows/ci.yml/badge.svg)](https://github.com/ProgAnakin/Suaipe/actions/workflows/ci.yml)
[![Version](https://img.shields.io/badge/version-2.0.1-0A48D8)](./CHANGELOG.md)
[![Tests](https://img.shields.io/badge/tests-462%20unit%20%C2%B7%20164%20browser%20%C2%B7%20235%20SQL-0A48D8)](#-quality)
[![Languages](https://img.shields.io/badge/languages-IT%20EN%20PT%20ES%20FR-4CCAFF)](./src/i18n/translations.ts)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20Edge%20Functions-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![License](https://img.shields.io/badge/license-Proprietary-071A55)](./LICENSE)

**An idle iPad in a shop becomes a short conversation.**<br/>
The customer swipes through eight questions, gets **one** product and a personal discount code by e-mail, in their own language.<br/>
The shop gets a contact, with consent, and numbers it can use.

### [Try it → suaipe.vercel.app](https://suaipe.vercel.app)

[See it move](#see-it-move) · [The look](#the-look) · [The screens](#the-screens) · [How it works](#how-it-works) · [Security](#️-security--privacy) · [Get started](#-getting-started)

</div>

---

## See it move

<table align="center">
  <tr>
    <td width="33%"><img src="docs/media/attract.webp" width="100%" alt="The attract screen: the glass S opens and the shop's next product comes out of it"/></td>
    <td width="33%"><img src="docs/media/quiz.webp" width="100%" alt="The quiz: thick white cards swiped to yes or no, each with a glass object of its topic"/></td>
    <td width="33%"><img src="docs/media/match.webp" width="100%" alt="The match: the two halves of the S close behind the chosen product on its podium"/></td>
  </tr>
  <tr>
    <td align="center"><b>It calls.</b><br/>The logo opens and the shop's own products come out of it.</td>
    <td align="center"><b>It asks.</b><br/>Eight cards, a swipe or a tap. The card follows the finger.</td>
    <td align="center"><b>It answers.</b><br/>The two halves close behind one product. That is the match.</td>
  </tr>
</table>

> [!NOTE]
> These films show **Vitrine**, the kiosk's new look. It is finished, tested and in this repository, but **switched off by default**: the shops still run the
> look [further down](#the-look-that-is-live-today). One setting turns it on, shop by shop or on a single iPad ([how](./docs/design/vitrine/README.md#switching-it-on)).
> Films and screenshots are recorded from the real app with fictional data (`npm run docs:films`, `npm run docs:screenshots`).

---

## The look

*Vitrine* is Portuguese and French for a shop window. The kiosk is a bright showroom, and the logo is its architecture: everything you can touch is made of the
logo's blue glass, and everything that carries something is white.

<img src="docs/media/look-logo.jpg" width="100%" alt="The logo, an S of blue glass in two pieces that fit; the No and Yes buttons made of the same glass; and the S behind the product it recommends"/>

The buttons are bars of the same glass, cut at the logo's angle. Colours, type, card and podium come from one small set of rules:

<img src="docs/media/look-system.jpg" width="100%" alt="Six colours from light to night, the Outfit typeface, the glass button, the question card and a product on the white podium"/>

Each of the eight topics has an object of its own, modelled in 3D, with a movement of its own when its card is on top:

<img src="docs/media/cards.webp" width="100%" alt="The eight topics as glass objects, moving: headphones, suitcase, dumbbell, chip, leaf, glasses, bolt and moon"/>

Motion always says something, nothing makes a touch wait, and *Reduce Motion* is honoured. The rules, the approved pictures and the 3D sources are in
[`docs/design/vitrine`](./docs/design/vitrine/README.md).

---

## The screens

<table align="center">
  <tr>
    <td width="20%"><img src="docs/screenshots/vitrine/attract.jpg" width="100%" alt="Attract"/></td>
    <td width="20%"><img src="docs/screenshots/vitrine/welcome.jpg" width="100%" alt="Welcome, with the consent"/></td>
    <td width="20%"><img src="docs/screenshots/vitrine/quiz.jpg" width="100%" alt="Quiz"/></td>
    <td width="20%"><img src="docs/screenshots/vitrine/result.jpg" width="100%" alt="Match"/></td>
    <td width="20%"><img src="docs/screenshots/vitrine/success.jpg" width="100%" alt="Done"/></td>
  </tr>
  <tr>
    <td align="center"><b>1 · Attract</b></td>
    <td align="center"><b>2 · Welcome</b><br/>language, name, consent</td>
    <td align="center"><b>3 · Quiz</b><br/>eight cards</td>
    <td align="center"><b>4 · Match</b><br/>one product</td>
    <td align="center"><b>5 · Done</b><br/>the code is on its way</td>
  </tr>
</table>

Turned on its side, the iPad gets layouts drawn for it, not the same ones squeezed:

<table align="center">
  <tr>
    <td width="33%"><img src="docs/screenshots/vitrine/attract-landscape.jpg" width="100%" alt="Attract, landscape"/></td>
    <td width="33%"><img src="docs/screenshots/vitrine/quiz-landscape.jpg" width="100%" alt="Quiz, landscape"/></td>
    <td width="33%"><img src="docs/screenshots/vitrine/result-landscape.jpg" width="100%" alt="Match, landscape"/></td>
  </tr>
</table>

And what the visitor takes home, in the language they chose:

<p align="center"><img src="docs/screenshots/mail.jpg" width="62%" alt="The e-mail: the product, its discount and the code, how to use it"/></p>

### For the people who run the shop

One light look for every staff page, drawn from the same logo and as quiet as the kiosk is lively: one bar, five places, the title is the filter.

<p align="center"><img src="docs/screenshots/manager.png" width="100%" alt="Customers: the list, and one customer's code open beside it, valid until tomorrow"/></p>
<p align="center"><b>Customers</b> · is this code good? One look, one button</p>

<table align="center">
  <tr>
    <td width="50%"><img src="docs/screenshots/products.png" width="100%" alt="Products of one store, with a product open"/></td>
    <td width="50%"><img src="docs/screenshots/stats.png" width="100%" alt="Stats: sign-ups of the last 7 days"/></td>
  </tr>
  <tr>
    <td align="center"><b>Products</b><br/>sold out? Switch it off, in this store only</td>
    <td align="center"><b>Stats</b><br/>one answer first, the rest below</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/email.png" width="100%" alt="E-mail: the texts beside the message the customer receives"/></td>
    <td width="50%"><img src="docs/screenshots/consulente.png" width="100%" alt="A sales guide for the consultants"/></td>
  </tr>
  <tr>
    <td align="center"><b>E-mail</b><br/>written beside what the customer reads</td>
    <td align="center"><b>Guides</b><br/>how to sell each product</td>
  </tr>
</table>

### The look that is live today

<details>
<summary>The kiosk the shops run now: same questions, same data, same guarantees</summary>
<br/>
<table align="center">
  <tr>
    <td width="20%"><img src="docs/screenshots/attract.jpg" width="100%" alt="Attract, current look"/></td>
    <td width="20%"><img src="docs/screenshots/welcome.jpg" width="100%" alt="Welcome, current look"/></td>
    <td width="20%"><img src="docs/screenshots/quiz.jpg" width="100%" alt="Quiz, current look"/></td>
    <td width="20%"><img src="docs/screenshots/result.jpg" width="100%" alt="Match, current look"/></td>
    <td width="20%"><img src="docs/screenshots/success.jpg" width="100%" alt="Done, current look"/></td>
  </tr>
</table>
</details>

---

## What a shop gets

- **Contacts it may use.** Name and e-mail with an explicit, unticked consent, stored with its time.
- **One recommendation, not a catalogue.** From the products that shop really has active, at its prices.
- **A personal discount code**, issued by the server and e-mailed in Italian, English, Portuguese, Spanish or French.
- **Several shops, one dashboard.** Each has its own active products, prices, photos and discounts.
- **Numbers that add up.** Started, reached a match, claimed, code used: per shop and per period, exact beyond 1,000 leads, exportable.
- **A kiosk that looks after itself.** It resets when a customer walks away, stays awake, and keeps working when the wifi does not.

**Built for** shops with a chosen range (tech, beauty, gifts, sport, fragrance) whose customers roughly know what they want and are put off by the choice.
**Status:** in production on iPad across four stores.

---

## How it works

1. **Attract** → a customer taps. **Welcome**: language (IT / EN / PT / ES / FR), first name, last name, e-mail and the privacy consent.
2. **Quiz**: eight yes/no cards, swiped or tapped. Each card belongs to one of eight tags — `audio`, `productivity`, `recovery`, `sport`, `style`, `tech`, `travel`, `wellness`; a "yes" activates its tag.
3. **Match**: every product in the store's catalogue carries about three tags. The product whose tags overlap most with the customer's wins (ties are broken at random); the match percentage kept with the lead is the share of its tags the customer activated, between 45 and 98.
4. **Claim**: the lead is stored (with the product snapshot and the consent timestamp) and a database webhook calls the `on-session-created` Edge Function, which issues the code (`SUP-XXXXXXXX##`, the last two digits being the discount), builds the e-mail in the customer's language and sends it through Brevo. It also relays the lead to a Google Sheet (CRM), if configured.
5. After 45 s without a touch (90 s on the welcome form and the result screen) the kiosk warns, then returns to the attract screen for the next customer.

```mermaid
flowchart LR
  subgraph iPad["📱 iPad kiosk — PWA"]
    A[Attract] --> W[Welcome + consent]
    W --> Q[Quiz · 8 swipes]
    Q --> M[Match]
    M --> S[Done]
  end

  subgraph Staff["🖥️ Staff areas — login + TOTP"]
    MG["/manager<br/>products · customers and codes · guides · more"]
    ST["/stats<br/>sign-ups · where people stop · CSV export"]
    CO["/consulente<br/>product guides"]
  end

  subgraph Supabase["☁️ Supabase"]
    DB[(PostgreSQL<br/>RLS on every table)]
    EF1[on-session-created]
    EF2[verify-pin]
    EF3[relay-to-sheets]
    Storage[(Storage<br/>product images)]
  end

  Brevo[Brevo<br/>transactional e-mail]
  Sheets[Google Sheets<br/>CRM]

  M -->|"INSERT quiz_session"| DB
  DB -->|"webhook"| EF1
  EF1 -->|"e-mail, 5 languages"| Brevo
  EF1 -->|"lead"| Sheets
  Q -.->|"funnel events"| DB
  Staff -->|"read / write, scoped by role"| DB
  iPad -.->|"staff PIN"| EF2
  MG -->|"upload"| Storage
```

---

## What is inside

### The kiosk (`/`)
- **Swipe quiz** — eight cards, gestures or buttons, haptic feedback where the device has it
- **Five languages** — Italian (the reference), English, Portuguese, Spanish, French; `<html lang>` follows the choice
- **Personal discount codes** — unique per visit
- **E-mail in the customer's language** — product, video, discount code, FAQ; the wording and a word from the store are edited in the Manager, per language, beside the real e-mail, and apply to the next one without a redeploy
- **Stays current** — the catalogue, prices, store settings and quiz cards are re-read when the iPad is idle on the attract screen (every five minutes), wakes up, reconnects or restarts; a half-answered refresh never replaces a good catalogue
- **Safe claims** — a lead is stored once even if the network drops the answer (idempotent retry); nothing waits forever (12 s per attempt)
- **Survives an outage** — when the shop's wifi or the backend is down, the kiosk keeps working on its last catalogue and keeps the leads on the iPad until they can be delivered (7 days at most)
- **Unattended** — inactivity reset, wake lock, an offline banner, a catalogue cache that survives a bad connection
- **Synthesised soundtrack** — generative Web Audio, no audio files

### Manager (`/manager`)
- **Products** — of one store (in the quiz or paused, price, photo, video, code discount, questions in the e-mail) or of all stores; bulk actions with Undo, prices by CSV, a product set sent to another store
- **Customers** — every sign-up with its code: valid, used or expired at a glance; search by code or name; filters; mark a code as used; send the e-mail again; export to CSV; delete old sign-ups (a store responsible: only their own store's)
- **Guides** — what the consultants read
- **More** — quiz questions (at most eight active), the e-mail's texts per language beside a preview, staff, and the history of changes
- **Roles** — `manager` (every store) · `consulente_responsabile` (their own store: Products, Customers, Stats, History) · `consulente` (guides only)
- Nothing typed is lost in silence, a save the database refuses says so, and what cannot be undone asks first, naming the store

### Stats (`/stats`)
- Sign-ups per day, by store and by product; opens on the last seven days
- Where people stop: `started → saw a product → asked for the code`, **for the selected store and dates**
- Hours, match, e-mails sent, codes used; GDPR-aware CSV export

### Consultants (`/consulente`)
- Read-only guides per product: what the customer sees, a description, two selling insights and the manager's advice, in Italian or English
- Files and manuals per product are not built: the table exists (`product_guide_files`), the pages do not show it

---

## 🛡️ Security & privacy

| Area | How it is handled |
|---|---|
| **Staff sign-in** | Supabase Auth + **TOTP (aal2) on every staff area** — an account without a TOTP factor must enrol before it gets in. `/manager` sends anyone below aal2 to the sign-in on `/stats`; `/consulente` has its own sign-in with the same step. The kiosk's staff entry (store selection, shortcuts to the dashboards) is a PIN checked by an Edge Function: constant-time comparison, per-address and global lockouts. |
| **Authorisation** | Row-Level Security on all 15 tables, role-scoped policies, and `SECURITY DEFINER` functions that check the caller's role themselves. Verified by an **attack suite that runs against the real schema** (`supabase/tests`, 235 checks) — see [QA report](./docs/qa/QA-REPORT.md). |
| **Customer data** | Name and e-mail are plaintext columns protected by RLS (managers: all stores; store responsibles: their own) plus the platform's at-rest encryption — a deliberate choice that keeps search possible ([ADR 003](./docs/adr/003-pii-encryption-at-rest.md)). Retention is a button in the Manager. The service worker never caches customer data. |
| **What the e-mail says** | The discount, product name, price, image and video in an e-mail come from **your database**, not from the browser that created the lead; an unknown product gets no e-mail. |
| **Abuse limits** | One e-mail per address per hour (case-insensitive, enforced server-side); at most five leads per address per hour and 120 leads per minute in the database; the e-mail webhook fails closed without its secret. |
| **Injection** | PostgREST filters are quoted; CSV cells and Google-Sheets cells cannot run as formulas; every value in an e-mail is HTML-escaped; there is no `dangerouslySetInnerHTML`. |
| **Transport & headers** | Strict CORS allow-list; CSP, HSTS and friends in `vercel.json`. |
| **Observability** | Optional Sentry (errors only, scrubbed of e-mail addresses and query strings; replay is off unless asked for). A scheduled workflow checks that the live backend answers. |

Report a vulnerability through [`SECURITY.md`](./SECURITY.md).

---

## 🚀 Getting started

**Requirements:** Node.js 20+ (22+ for the optional `cap:*` scripts of the native shell), npm, a Supabase project.

```bash
git clone https://github.com/ProgAnakin/Suaipe.git
cd Suaipe
npm install
cp .env.example .env      # fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev               # http://localhost:8080
```

**Putting it in production** — database, Edge Functions, secrets, the webhook, the stores, the first manager, the first iPad — is one checklist: **[docs/deployment.md](./docs/deployment.md)**.

### Configuration

| Variable | Where | What |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | build | your Supabase project (anon key only — never the service-role key) |
| `VITE_STORES` | build, optional | your stores as one-line JSON; the built-in list is used when unset or malformed |
| `VITE_SITE_URL` | build, optional | the deployed origin, used to make product images absolute in e-mails |
| `VITE_PRIVACY_CONTROLLER`, `VITE_PRIVACY_EMAIL` | build, **set them** | the company that operates the kiosks and a contact it reads — printed in the GDPR notice (defaults: Suaipe / privacy@suaipe.app) |
| `VITE_SENTRY_DSN` | build, optional | error tracking |
| `VITE_COOLDOWN_BYPASS_EMAILS` | build, optional | staff addresses that skip the cooldown *screen* (cosmetic) |
| Edge Function secrets | Supabase | `BREVO_API_KEY`, `EMAIL_SENDER`, `WEBHOOK_SECRET` (**required**), `STAFF_PIN`, `ALLOWED_ORIGIN`, `SITE_URL`, `GOOGLE_SHEETS_WEBHOOK_URL` — see [`.env.example`](./.env.example) |

### Scripts

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `preview` | develop, production build, preview it |
| `npm run typecheck` · `lint` | TypeScript · ESLint |
| `npm test` | unit tests (Vitest) |
| `npm run test:e2e` | every browser test (see below) · `test:e2e:smoke` the fast ones · `test:e2e:resilience` the brute-force ones |
| `npm run test:sql` | build the database from zero and attack it as every role (needs `psql` and a disposable PostgreSQL) |
| `npm run docs:screenshots` · `docs:films` · `docs:marketing` | retake every screenshot, film and social picture from the running app |
| `npm run cap:ios` · `cap:android` | native shells through Capacitor |

---

## ✅ Quality

| Layer | What runs | Where |
|---|---|---|
| **Types, lint, build** | `tsc`, ESLint, Vite production build, `npm audit` on production dependencies | every push (GitHub Actions) |
| **Unit: 462 tests** | matching algorithm, validators, CSV / pagination / search-filter helpers, i18n completeness, hooks, the Edge-Function helpers | every push |
| **Browser: 164 tests** | the **real kiosk** driven end to end against an in-memory backend that can misbehave: dropped and lost responses, hangs, offline, corrupt device storage, hostile input, 5 languages × the whole visit, up to 20 screen sizes × every screen, in both looks, seeded random-tap chaos, a 12-visit soak; and the staff areas with 2,500 leads | smoke on every push; the brute-force suite as its own (advisory) job |
| **SQL: 235 checks** | all 67 migrations applied to an empty PostgreSQL, then every role attacks the schema (forged discounts, mass deletion, PIN guessing, cross-store reads…) — the whole suite three times: as shipped, with the second factor enforced, and on a database that had drifted — plus 65 checks of the aal1/aal2 gate | every push |

The browser suite runs on **WebKit** (the engine of a real iPad) in CI. Where WebKit cannot be installed, `E2E_BROWSER=chromium npm run test:e2e` runs the same specs on Chromium with iPad emulation.

**Supported screens:** iPad (mini → Pro 12.9″, both orientations); a phone in portrait works for the demo. Phones in landscape and 320 px devices are not supported.

### Known limitations

- **Product copy is single-language.** Names, descriptions and FAQs live once in `custom_products`; the interface, the quiz cards and the e-mail template are per-language.
- **Offline, the e-mail waits.** A lead claimed without a connection is kept on the iPad for up to seven days and delivered when the network is back; the code goes out then, not before.
- **A code is valid for 24 hours, by convention.** The e-mail says so and the Customers page shows older codes as expired, but the till is not connected: the shop checks the code by hand.
- **Bundled demo catalogue.** `src/data/products.ts` is a fallback used only when the catalogue can be read neither from the database nor from the cache at start-up (and as the matcher's test fixture). The live catalogue is `custom_products`.
- Dev-tooling dependencies still carry advisories (`npm audit`); none ships to users.

---

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| Framework | React 18 + TypeScript (Vite + SWC) |
| UI | Tailwind CSS · shadcn/ui · Framer Motion (`reducedMotion="user"`) |
| Data | Supabase — PostgreSQL, RLS, Edge Functions (Deno), Storage, Realtime · React Query |
| E-mail / CRM | Brevo (transactional) · Google Sheets (server-side relay) |
| PWA | vite-plugin-pwa + Workbox (the app itself for offline use, and the public catalogue tables network-first; never customer data). An open kiosk picks up a new version by itself while the attract screen is idle |
| Errors | Sentry (optional) |
| Tests | Vitest · Testing Library · Playwright · plain `psql` |
| Deploy | Vercel (production = `main`) · Capacitor for native shells |

---

## 📁 Project structure

```
src/
├── pages/            Index (the kiosk orchestrator), Manager, Stats, Consulente, ResetPassword, Privacy
├── components/       kiosk screens · kiosk/ (the new look) · staff/ (frame and parts of the staff pages) · manager/ · stats/ · consulente/ · ui/ (shadcn)
├── data/             products.ts (matching algorithm + fallback), questions.ts, quiz-cards.ts, stores.ts
├── hooks/            wake lock, inactivity reset, kiosk mode, background music, sounds, online status …
├── i18n/             translations (5 languages) + language context
├── lib/              validators, csv, fetchAllPages, postgrestFilter, withTimeout, startupCache, imageProcessing …
└── __tests__/        unit tests

supabase/
├── functions/        on-session-created · verify-pin · relay-to-sheets · _shared
├── migrations/       versioned SQL — apply in order, from an empty database
└── tests/            the SQL attack suite (run.sh)

e2e/                  Playwright specs + support/ (mock backend, kiosk driver, staff sessions)
docs/                 deployment · runbook · edge functions · hardening · ADRs · QA reports · design · screenshots, films and social pictures
video/                the product film (Remotion) — an isolated project, never imported by src/
```

---

## 🗄️ Database

| Table | Purpose |
|---|---|
| `quiz_sessions` | one row per claimed match: contact, answers, product snapshot, store, language, consent timestamp, discount code, redemption |
| `quiz_funnel_events` | `quiz_started` / `result_shown` / `claimed` |
| `custom_products` | **the live catalogue** |
| `product_settings` | per-store overrides: active, price, photo, video, discount, FAQ |
| `product_global_status` | products hidden in every store |
| `quiz_cards` | the eight questions, per language, drag-and-drop order |
| `email_template` | the customer e-mail wording, one row per language |
| `product_guides` · `product_guide_files` | consultant guides (the files UI is not built) |
| `store_roles` | role of each staff account |
| `manager_audit_log` | catalogue change history |
| `app_config` | the bcrypt hash of the staff PIN (database fallback) |
| `admin_access_log` · `login_attempts` · `cooldown_check_log` | brute-force and abuse counters |

Every table has Row-Level Security; the functions the browser may call are listed, with their callers, in [`supabase/tests/security.sql`](./supabase/tests/security.sql).

## 🛣️ Admin routes

| Route | Access | Purpose |
|---|---|---|
| `/manager` | login + TOTP, by role | products, customers and codes, guides, quiz questions, e-mail, staff, history |
| `/stats` | login + TOTP | the sign-in page for every staff area, and the dashboard |
| `/consulente` | own sign-in + TOTP, any staff role | read-only product guides |
| `/reset-password` | the e-mailed recovery link | set a new password |

Staff can also reach these from the kiosk: tap the **logo six times** (or the **store badge**) → PIN → choose the device's store, open a dashboard, or lock the kiosk.

---

## 📚 More documentation

| | |
|---|---|
| [`docs/deployment.md`](./docs/deployment.md) | the go-live checklist |
| [`docs/runbook.md`](./docs/runbook.md) | what to do when an e-mail does not arrive, the kiosk sticks, a PIN locks out… |
| [`docs/edge-functions.md`](./docs/edge-functions.md) | the three functions: secrets, payloads, limits |
| [`docs/server-hardening.md`](./docs/server-hardening.md) | the hardening log |
| [`docs/qa/QA-REPORT.md`](./docs/qa/QA-REPORT.md) | what was attacked, what broke, what was fixed |
| [`docs/design/vitrine`](./docs/design/vitrine/README.md) | the look: rules, pictures, 3D sources, how to switch it on |
| [`docs/design/staff`](./docs/design/staff/README.md) | the staff pages: rules, colours, parts |
| [`docs/marketing`](./docs/marketing/README.md) | pictures for social media, in three languages |
| [`docs/adr/`](./docs/adr/) | architecture decision records |
| [`CHANGELOG.md`](./CHANGELOG.md) · [`CONTRIBUTING.md`](./CONTRIBUTING.md) | history · how to contribute |

---

<div align="center">

<img src="docs/assets/suaipe-logo-animated.svg" alt="Suaipe — swipe · match · convert" width="700"/>

</div>

---

## 👤 Author & license

**Costanzo Annichini** — Suaipe was conceived, designed and built end to end as an independent project: the swipe interaction and matching algorithm, the Supabase backend and security model, the multilingual e-mail automation, and the manager, stats and consultant areas.

- **GitHub:** [github.com/ProgAnakin](https://github.com/ProgAnakin)
- **LinkedIn:** [linkedin.com/in/costanzoannichini](https://www.linkedin.com/in/costanzoannichini/)

### License

Proprietary — © Costanzo Annichini. All rights reserved.
