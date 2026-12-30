# Operational Runbook

Triage guide for the most common incidents on a suaipe deployment. Each
section: **symptom → first checks → fix**. If none of the fixes apply, escalate
with a copy of the relevant Edge Function logs and the affected `quiz_sessions.id`.

---

## 0. The backend is away (paused project, outage, shop without internet)

**Symptom:** the *Backend health* workflow fails, `/manager` and `/stats` do not load, or the staff overlay of a kiosk
(tap the store badge → PIN) shows **📥 N leads waiting for a connection**.

**What the kiosk does meanwhile:** it keeps serving customers from its cached catalogue (up to 7 days old). A claim that
nobody answers is kept on that iPad (`localStorage`, key `wb_claim_outbox`), the customer is told the e-mail follows, and the
kiosk retries at start-up, when the network returns and every minute. A lead is deleted from the iPad the moment it is
delivered, or after **7 days**. The staff PIN cannot be checked without a connection, so
that number can be read only while the backend answers the PIN (for example when only the shop's leads are stuck).

**Fix:**

1. Supabase dashboard → the project says **Paused** → *Resume project*. A free-plan project is paused after about a week with
   little activity, and can be resumed for **90 days** only; after that you can download the backup but not restart the
   project. A shop should not run on the free plan: paid projects are never paused.
2. Not paused? <https://status.supabase.com>, then the wifi of the shop.
3. **Do not** clear the site data of an iPad, reinstall the app or remove it from the Home Screen while leads are waiting:
   that deletes them. Leave the kiosk open and online; the count in the overlay goes down on its own.
4. Delivered leads are dated by the moment of delivery (`created_at`); `consent_given_at` holds the moment of the visit. The
   funnel (`quiz_started`, `result_shown`, `claimed`) of such a visit is recorded on delivery too, not before.

---

## 1. Customer didn't receive the discount email

**Symptom:** customer finished the quiz, saw the success screen, but no email
arrived (including spam folder).

**Triage order:**

0. **Try the button first.** `/manager` → Customers → *Filter* → *Not sent, no code* or *Not sent, code ready* → open the customer → **Send the e-mail again** (sign-ups up to 24 hours old). When there are any, the page says so above the list, with **Show**.
   It repeats the webhook's call with the same code, waits for the answer and names the reason if it cannot send. An e-mail known
   to be sent is never repeated; only if the provider took it and its answer was lost can a resend, five minutes later, bring a second
   copy — with the same code.
   "The e-mail webhook is missing or disabled" → step 3; "the provider has not accepted it" → steps 1 and 2.

1. **Brevo log first.** Dashboard → Statistics → Emails. Search by recipient
   address.
   - `Consegnata` / `Inviata`: email left Brevo. Ask the customer to check
     spam + the address they typed. Compare with `quiz_sessions.email` row.
   - `Bloccata` / `Blocked`: recipient is on Brevo's suppression list (prior
     unsubscribe, hard bounce, or spam complaint). Fix: Brevo → Contacts →
     find the address → **Resubscribe** / **Remove from blocklist**. Send
     again only with the customer's explicit consent.
   - `Errore` / `Error`: usually the wrong sender or DKIM failure. Check the
     sender shown in the log — must match the `EMAIL_SENDER` Edge Function
     secret. If it's something else, the secret is unset (fallback is
     `noreply@suaipe.app`) or the Edge Function deployment is stale;
     redeploy `on-session-created` from the Dashboard.
   - **Nothing logged at all:** the Edge Function never called Brevo. Continue
     to step 2.

2. **Edge Function logs.** Supabase Dashboard → Edge Functions →
   `on-session-created` → Logs. Filter by the `session_id` (it's logged on
   the success line).
   - `could not reserve the e-mail — nothing sent`: the database call `begin_session_email` failed. Usually transient: resend from
     `/manager`. If it repeats, migration `20261224000001` is missing.
   - `not sent: already_sent | in_progress | rate_limited | expired`: the database said no, and why.
   - `unknown product — no e-mail sent`: the lead's product is no longer in the global catalogue.
   - `catalogue not readable — nothing sent`: a database hiccup, three times in a row. Resend from `/manager`.
   - `Brevo refused: <status> <code>`: the provider refused it; fix the cause, then resend from `/manager`.
   - No log at all for the session: the webhook isn't firing. Continue to
     step 3.

3. **Webhook config.** Database → Webhooks → `on-session-created`.
   - Confirm: table = `quiz_sessions`, event = `Insert`, type = Edge Function.
   - HTTP Headers must include `x-webhook-secret` matching the `WEBHOOK_SECRET`
     secret on the Edge Function. Mismatched secrets cause silent 200 rejections.
   - Click **Send a test event** with a known row — if it doesn't trigger,
     the webhook is broken; recreate it.

4. **Rate limit.** Each email address gets one email/hour by design (server
   side, in `on-session-created`). Check `quiz_sessions` for another row
   from the same email with `email_sent = true` and `created_at > NOW() - '1
   hour'`. If you need to bypass for staff testing, add the address to the
   `WHITELIST_EMAILS` secret on the Edge Function (comma-separated list).

---

## 2. Kiosk stuck on the loading spinner

**Symptom:** customer taps "Start" and the rotating-card screen never advances
to the quiz.

**Triage:**

1. **Offline?** Look at the top of the screen — if the "offline" banner
   is showing, the kiosk lost network. Check the iPad's WiFi. The cache is
   designed to serve the last-known catalog so the quiz should still load
   from cache; if not, the cache was never written (first-time load on this
   device).

2. **First-time load on this iPad with bad network?** The startup `Promise.all`
   now has a `.catch` that forces `settingsLoadFailed = true` and lets the
   user proceed with the bundled fallback questions/products. The fallback
   timeout is 10 s. If you see a flash of the loading screen and then the
   welcome screen with an amber "Catalog offline" badge, the fallback fired.

3. **Catalog still loading after 10 s with good network?** Open DevTools
   (Brave: `Cmd+Shift+P`) and check the Network tab for failed Supabase calls.
   Typically one of `product_settings`, `custom_products`,
   `product_global_status`, `quiz_cards` returning a 401/403 — RLS broken
   for the anon role. Check the latest migrations for any policy that may
   have been dropped.

---

## 3. PIN login failing repeatedly

**Symptom:** staff enters the right PIN and gets "Incorrect PIN" or the
lockout message.

**Triage:**

1. **STAFF_PIN secret matches what staff is entering?** Supabase Dashboard →
   Edge Functions → `verify-pin` → Secrets. The value is plaintext — confirm
   no leading/trailing spaces.

2. **Locked out?** The countdown is shown in the UI. In the function's memory:
   - **Per address:** 5 wrong PINs within 5 min lock that address for 2 min.
   - **Everyone:** 20 wrong PINs within 5 min, from anywhere, lock every address until the
     oldest of them is 5 min old (so guessing spread over many addresses is throttled too).
   - Behind them, the counter that lasts, in `admin_access_log`: 3 wrong PINs per device in 2 min, 10 per address in
     10 min, 20 for everyone in 5 min. A cold start or a redeploy of `verify-pin` does **not** clear it: wait for the countdown.
   - The right PIN refused with **no** countdown: look for `attempt not recorded` in the function's log — an attempt the
     database could not count is refused.
   - The "address" is what the platform saw (`cf-connecting-ip`, `x-real-ip`, the last
     `x-forwarded-for` entry) — never a value the browser sends. **Every iPad behind the same
     shop router shares one address**, so a customer mashing the PIN pad on one iPad can lock
     the others out of the staff overlay for two minutes.

3. **Fallback to DB path active?** If `STAFF_PIN` is NOT set, the function
   falls back to bcrypt against `app_config.staff_pin_hash`. Confirm migration
   `20260507000004` ran. The DB path uses the `verify_staff_pin` RPC, which logs
   every attempt in `admin_access_log` and has its own limits (3 wrong PINs per
   device in 2 min, 10 per address in 10 min, 20 for everyone in 5 min); query the
   table to see what the server saw:
   ```sql
   select created_at, client_id, ip_address, success
     from admin_access_log
    order by created_at desc
    limit 50;
   ```
   Prefer the `STAFF_PIN` secret and use six digits or more: four digits fall to
   a patient attacker even at 20 guesses per five minutes.

4. **Changing the PIN** means changing it in **both** places: the kiosk asks the database itself when the function does not answer, so an
   old hash keeps an old PIN alive. The secret first (Dashboard → Edge Functions → Secrets), then, in the SQL editor:
   ```sql
   insert into public.app_config (key, value)
   values ('staff_pin_hash', extensions.crypt('<the new PIN>', extensions.gen_salt('bf')))
   on conflict (key) do update set value = excluded.value;
   ```
   Or `delete from public.app_config where key = 'staff_pin_hash';` to keep the secret as the only door.

---

## 4. /manager shows empty data or "forbidden"

**Symptom:** signed-in user reaches /manager but the pages are empty or show 403.

**Triage:**

1. **Does this user have a `store_roles` row?** Supabase → SQL Editor:
   ```sql
   select sr.role, sr.store_id, u.email
     from store_roles sr
     join auth.users u on u.id = sr.user_id
    where u.email = '<their-email>';
   ```
   If no row, they have no permissions. Insert one via **/manager → More →
   Staff** (signed in as another manager) or via SQL in the SQL Editor. The very
   first manager has to be created in SQL — see `docs/deployment.md`, step 3.

2. **A store responsible sees nothing in History?** Expected — they only see audit
   entries for their own `store_id`. If the historical rows were inserted
   before the `store_id` column was added (migration `20260429000004`), their
   `store_id` is NULL and consulenti can't see them. Managers still see all.

3. **"forbidden: caller is not a manager":** The Staff page uses
   `*_store_roles_admin` RPCs that explicitly require the `manager` role.
   Consulenti can't manage other users by design.

---

## 5. Email rendering looks broken (raw `<strong>` tags etc.)

**Symptom:** customer received the email but it shows literal HTML tags.

**Cause:** the `header_title` / `header_subtitle` template fields are
intentionally rendered as raw HTML. If a manager pasted text containing
`<` that wasn't a real tag, the email client renders the rest of the body
incorrectly.

**Fix:** /manager → More → E-mail → pick the affected language → either
remove the stray `<`/`>` characters or wrap them in HTML entities (`&lt;`,
`&gt;`). Save. The next email uses the new template (no deploy needed).

---

## 6. Storage usage growing fast

**Cause:** `quiz_sessions` and `manager_audit_log` grow unbounded by default.

**Fix:**

- Old leads: **/manager → Customers → ⋯ → Delete old sign-ups** (a manager deletes every store's,
  a store responsible only their own store's). The button calls `purge_sessions_older_than`,
  which checks the signed-in user's role — so it cannot be called from the SQL Editor, which
  runs as the database owner with no user. From the SQL Editor delete directly:
  ```sql
  delete from quiz_sessions where created_at < now() - interval '30 days';
  ```
- Audit log older than 2 years (manager-only, from the signed-in app):
  ```sql
  select purge_audit_log_older_than(730);
  ```
  The function refuses to purge less than 180 days of history. From the SQL Editor:
  `delete from manager_audit_log where created_at < now() - interval '730 days';`

Decide the retention period with your data-protection officer — the leads hold names and e-mail
addresses.

---

## 7. Edge Function redeploy didn't take effect

**Symptom:** updated code in repo but production still behaves as before.

**Cause:** Vercel auto-deploys frontend from GitHub on push to `main`. Supabase
Edge Functions do **not** auto-deploy. You must redeploy manually.

**Fix:**

```bash
# Locally with the Supabase CLI
supabase functions deploy on-session-created
supabase functions deploy verify-pin
supabase functions deploy relay-to-sheets
```

Or via the Dashboard → Edge Functions → click the function → copy/paste
`supabase/functions/<name>/index.ts` from the repo → Deploy.

---

## 8. A new version of the app is live, but an iPad still shows the old one

**How it should go:** while the attract screen stands idle the kiosk asks the host for a new version every 15 minutes and, once
it is downloaded and nobody has touched the screen for 30 seconds, loads it by itself. Never during a customer's visit.

**Still old after half an hour:** check the wifi, then open the app, wait a minute, close it and open it again. Do **not** clear the
site's data to force it: that deletes the leads still waiting on that iPad (§0).

**Versions before this mechanism** (December 2026 and earlier) learn it only the old way: every iPad has to be opened **twice** once.

**Rolling back** (Vercel → Deployments → the last good one → Promote) reaches the iPads the same way, so a bad version leaves them within
about 15 minutes too — and, equally, reaches them that fast. Try a release on one device first.

---

## Useful queries

```sql
-- Sessions with NULL discount_code that should have one
select id, email, created_at, email_sent
  from quiz_sessions
 where email_sent = true and discount_code is null;
-- Should return zero rows after migration 20260518000003.

-- Last 50 emails sent
select created_at, email, store_id, discount_code, match_percent
  from quiz_sessions
 where email_sent = true
 order by created_at desc
 limit 50;

-- Wrong staff PINs in the last day, by address
select ip_address, count(*) as failures, max(created_at) as last_try
  from admin_access_log
 where not success and created_at > now() - interval '1 day'
 group by ip_address
 order by failures desc;
```
