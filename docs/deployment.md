# Go-live checklist

Everything that has to exist before a store puts Suaipe in front of customers, in the order to do it.
Budget about an hour. The one step that is easy to forget — and expensive to forget — is **step 2**.

## 1. Supabase project

1. Create a project (any region close to the stores).
2. **Authentication → Providers → Email:** turn **off** "Allow new users to sign up". Staff accounts are
   created by you (Authentication → Users → *Add user*); several policies and RPCs accept "any signed-in
   user" as the lowest tier, so open sign-ups would hand strangers that tier.
3. **Authentication → Multi-Factor:** TOTP stays enabled. Every staff area demands it — a new account is
   walked through enrolling an authenticator app the first time it signs in.
4. **Storage:** nothing to do by hand. The migrations create the public bucket `product-images` (5 MiB, JPEG/PNG/WebP only)
   with its policies. Managers upload product, store and quiz-card photos there; the Manager re-encodes them first (product
   photos up to 1600 px, a cut-out keeps its transparent background as PNG, the rest becomes JPEG).

## 2. Database — apply every migration, in order, from empty

```bash
npm i -g supabase            # or: npx supabase …
supabase login
supabase link --project-ref <your-project-ref>
supabase db push             # applies supabase/migrations/*.sql in filename order
```

All 65 migrations apply to an empty database (CI proves it on every push). The three of `20261011…` are the pre-sale
hardening; the three of `20261119…` close smaller holes found by the external review (the image bucket's limits, the
guides' role check, the funnel clock and the per-caller login throttle) — additive, optional for a running kiosk, but
apply them too. `20261011000001_security_hardening.sql` and `20261011000002_funnel_events_scope.sql` are **not
optional**: before them, anyone holding the public anon key could delete leads, forge discounts and guess the
staff PIN without limit, and any signed-in account could read every store's funnel. `20261011000003` adds the
second-factor switch of step 8 — it changes nothing until you turn it on. If you are updating an existing
project rather than starting a new one, apply them first. **`20261224000001_one_email_per_lead.sql` must be applied before `on-session-created` is deployed** — the function
asks it for permission to send, and sends nothing without it.

> **⚠ An existing database whose migrations were applied by hand has no history, and `supabase db push` would run ALL of them
> from the first one** — including `20260606000001_suaipe_catalog_reset.sql`, which deletes and reseeds the catalogue, and the early
> ones that open the catalogue to everybody. Look first: `supabase migration list`. Versions missing on the *remote* side although
> their objects exist must be marked, not run: `supabase migration repair --status applied <version> …`. If the CLI proposes
> `--include-all`, stop.
>
> The original live project is in that state: its ten latest migrations (`20261011000001` … `20261226000001`) were applied and
> recorded between 2026-12-23 and 2026-12-25; the 55 earlier ones are in place but not recorded, so the CLI refuses to push until they are repaired.

Then check it took:

```bash
# any disposable PostgreSQL — never the project itself; see supabase/tests/README.md
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres supabase/tests/run.sh
```

## 3. The first manager

Roles are granted by managers, so the first one is created in the SQL editor. Sign in once with the account
(so it exists in `auth.users`), then:

```sql
INSERT INTO public.store_roles (user_id, role)
SELECT id, 'manager' FROM auth.users WHERE email = 'you@your-company.com';
```

From then on, **/manager → More → Staff** grants `manager`, `consulente_responsabile` (one store) and
`consulente` to everybody else.

## 4. Stores

Set `VITE_STORES` where the front end is built (step 6) — one line of JSON, an `id` per store that you will
never change (it is stored with every lead):

```
VITE_STORES=[{"id":"store-a","name":"My Brand Store A","shortName":"Store A"},{"id":"store-b","name":"My Brand Store B","shortName":"Store B"}]
```

Without it the built-in list applies. Remember to replace the demo products that the migrations seed
(**/manager → Products → All stores**, in the menu of the title) and the quiz questions (**More → Quiz questions**).

## 5. Edge Functions

```bash
supabase functions deploy on-session-created verify-pin relay-to-sheets

# FIRST installation only. On a project that already works, set just the one value you mean to change: a new
# WEBHOOK_SECRET here without the same value in the webhook's header stops every e-mail.
supabase secrets set \
  BREVO_API_KEY=… \
  EMAIL_SENDER=noreply@your-domain.com \
  WEBHOOK_SECRET=$(openssl rand -hex 24) \
  STAFF_PIN=<six or more digits> \
  ALLOWED_ORIGIN=https://your-kiosk-domain.com \
  SITE_URL=https://your-kiosk-domain.com
# optional: GOOGLE_SHEETS_WEBHOOK_URL=…   SHEETS_TIMEZONE=Europe/Rome   WHITELIST_EMAILS=…
```

- `EMAIL_SENDER` must be a sender (domain) verified in Brevo with SPF/DKIM, or the e-mails land in spam.
- `WEBHOOK_SECRET` is **required**: without it the e-mail function rejects every call, and no customer gets
  an e-mail.
- `STAFF_PIN`: the kiosk's staff PIN. Use six digits or more: wrong guesses are limited per device and per
  address, and to 20 for everyone within five minutes, which makes brute force impractical — a longer PIN makes
  it hopeless. The database may hold a second copy (`app_config.staff_pin_hash`), which answers when the function
  cannot: **a new PIN means changing both** (`runbook.md` §3).
- **Edge Functions do not deploy by themselves** — redeploy after every change under `supabase/functions/`.

**Database webhook** (Database → Webhooks → *Create*): table `quiz_sessions`, event **Insert**, type
*Supabase Edge Functions* → `on-session-created`, with the HTTP header `x-webhook-secret: <the same value>`.

Then edit the e-mail wording (**/manager → More → E-mail**): the *Sender* and the *Signature*
that appears in the footer both start as `Suaipe` — make them yours. The wording is read at send time, so
the next e-mail already uses it.

## 6. Front end (Vercel)

Import the repository; production is the `main` branch. Environment variables:

| variable | value |
|---|---|
| `VITE_SUPABASE_URL` | the project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | the **anon / publishable** key — never the service-role key (the build **fails** on a service-role JWT, a `sb_secret_…` key or an `sbp_…` token) |
| `VITE_STORES` | step 4 |
| `VITE_SITE_URL` | your production origin |
| `VITE_PRIVACY_CONTROLLER`, `VITE_PRIVACY_EMAIL` | **the company that operates the kiosks** and a contact it reads — they are printed in the GDPR notice the customer accepts. Have the notice reviewed by your legal adviser / DPO before launch |
| `VITE_PRIVACY_SHEETS` | leave unset while you use the Google Sheets relay (`GOOGLE_SHEETS_WEBHOOK_URL`, step 5): the notice then tells the customer that a copy of the record is kept there. Set it to `false` only if the relay is off — keep the two in step |
| `VITE_SENTRY_DSN`, `SENTRY_*` | optional, see `.env.example`. With a DSN the app reports **errors only**, scrubbed of e-mail addresses, query strings and user data (no tracing, no session replay unless `VITE_SENTRY_REPLAY=true`); the privacy notice then names Sentry as a recipient |

`vercel.json` already carries the security headers, the CSP and the SPA routing. If your Supabase project is
served from a custom domain (not `*.supabase.co`), add that domain to `connect-src`, `img-src` and `media-src`
in the CSP, or the kiosk will not reach it.

## 7. Every iPad

1. Open the site in Safari → *Share* → **Add to Home Screen**. Open it from the Home Screen icon.
2. Tap the **logo six times** (or the store badge) → enter the PIN → **choose the store** of this iPad.
   A kiosk with no store refuses to start a quiz and says so.
3. Settings → Accessibility → **Guided Access** (or MDM single-app mode) to keep customers inside the app;
   keep the iPad powered (the app holds a wake lock), and Auto-Lock off. In Settings → Apps → Safari → **AutoFill**, turn
   *Use Contact Info* off: the form asks the browser not to suggest anybody's details, the setting makes sure of it.
4. Do one full visit with your own address: the e-mail should arrive within a minute, the lead should show
   in **/manager → Customers** with its code, and **Mark as used** should work.

## 8. Require the authenticator code in the database too

Every staff page asks for the TOTP code, but only in the browser: someone with a staff *password* could call the
REST API directly and never be asked for it. Migration `20261011000003` closes that — behind a switch, **off** until you
are ready, so applying it locks nobody out. Once every staff account has enrolled an authenticator:

```sql
-- accounts that hold a role but have no verified authenticator yet (they would be locked out)
SELECT u.email, sr.role
FROM public.store_roles sr
JOIN auth.users u ON u.id = sr.user_id
WHERE NOT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = u.id AND f.status = 'verified');
-- … must return no rows. Then:
UPDATE public.app_config SET value = 'on' WHERE key = 'require_mfa';   -- effective immediately
```

Sign in at `/stats`, enter the code, open `/manager`: everything works as before. A session that is
password-only now sees no leads and cannot call the staff functions. To roll back, set the value to `'off'`.
The kiosk is unaffected either way (claims, funnel events and catalogue reads never need the code).

## 9. After go-live

- **Watch the backend.** Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as GitHub repository *variables*: the
  *Backend health* workflow then reads the live quiz cards three times a day and e-mails you when that fails. Put the
  Supabase project on a paid plan before the first customer: a free one is **paused** after about a week with little activity
  ([`runbook.md`](./runbook.md) §0).

- The catalogue, prices, store settings and quiz cards you change in the Manager reach the iPads within
  five minutes of being idle (and at every restart) — no reload needed.
- A new version **of the app** reaches an open kiosk while its attract screen is idle, within about 15 minutes. iPads still running
  a version older than this mechanism need to be opened twice, one last time ([`runbook.md`](./runbook.md) §8).
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` must be set for *Production* and *Preview*: the build stops without them
  (it used to succeed and publish a blank page).
- `docs/runbook.md` has the triage for the usual incidents; `supabase/tests/run.sh` is the regression net for
  any change to a policy or an RPC.
- Retention: **/manager → Customers → ⋯ → Delete old sign-ups** removes old leads (a store responsible can only
  delete their own store's). Decide your retention period with your data-protection officer.
