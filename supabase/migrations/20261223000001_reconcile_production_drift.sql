-- The live database and this repository had drifted apart, in both directions (compared object by object on 2026-12-23).
--
-- 1. THE LIVE DATABASE HAD POLICIES NO MIGRATION LEAVES BEHIND. Permissive policies are OR-ed together, so one
--    forgotten `USING (true)` voids every careful policy beside it:
--      · "anon manage …" on custom_products, quiz_cards and product_global_status — anyone holding the public key
--        could rewrite the catalogue, the questions and the texts customers read (created by early migrations; the
--        later ones that drop them never reached the live database);
--      · auth_read / auth_write — any signed-in account, whatever its role, read every lead and every funnel event and
--        rewrote every store's settings;
--      · insert_only — a second INSERT policy WITH CHECK (true) on quiz_sessions, which made the hardened one of
--        20261011000001 pointless.
--    It also lacked the trigger behind the per-address limit, and two CHECKs and a unique index on the funnel.
--
-- 2. THE REPOSITORY LACKED TWO COLUMNS THE APP READS. product_settings.image_url / video_url were added by hand in the
--    dashboard. In a database built from the migrations the kiosk's first query failed, and it fell back to the
--    bundled demo products for ever.
--
-- Idempotent; a no-op, apart from the two columns, on a database that never drifted. supabase/tests/drift-production.sql
-- reproduces the drift, and run.sh proves that the whole attack suite passes after this file.

-- ── 1a. policies that must not exist ──────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "anon manage custom products" ON public.custom_products;
DROP POLICY IF EXISTS "anon manage global status"   ON public.product_global_status;
DROP POLICY IF EXISTS "anon manage quiz_cards"      ON public.quiz_cards;
DROP POLICY IF EXISTS auth_write                    ON public.product_settings;
DROP POLICY IF EXISTS public_read                   ON public.product_settings; -- same as product_settings_select_public
DROP POLICY IF EXISTS auth_read                     ON public.quiz_sessions;
DROP POLICY IF EXISTS insert_only                   ON public.quiz_sessions;
DROP POLICY IF EXISTS auth_read                     ON public.quiz_funnel_events;
DROP POLICY IF EXISTS insert_only                   ON public.quiz_funnel_events;

-- ── 1b. protections that must ─────────────────────────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS enforce_email_rate_limit ON public.quiz_sessions;
CREATE TRIGGER enforce_email_rate_limit
  BEFORE INSERT ON public.quiz_sessions
  FOR EACH ROW EXECUTE FUNCTION public.check_email_insert_limit();

DO $$
BEGIN
  -- NOT VALID: checks every new row without judging the old ones (sample events with hand-written keys)
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quiz_funnel_events_event_type_check') THEN
    ALTER TABLE public.quiz_funnel_events ADD CONSTRAINT quiz_funnel_events_event_type_check
      CHECK (event_type IN ('quiz_started', 'result_shown', 'claimed')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quiz_funnel_events_funnel_key_check') THEN
    ALTER TABLE public.quiz_funnel_events ADD CONSTRAINT quiz_funnel_events_funnel_key_check
      CHECK (funnel_key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') NOT VALID;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS uq_funnel_key_event_type ON public.quiz_funnel_events (funnel_key, event_type);
CREATE INDEX IF NOT EXISTS idx_funnel_key ON public.quiz_funnel_events (funnel_key);

-- ── 2. columns the app reads ──────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.product_settings
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS video_url text;

-- ── 3. say it out loud if another one is hiding ───────────────────────────────────────────────────────────────
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT tablename, policyname, cmd FROM pg_policies
     WHERE schemaname = 'public' AND permissive = 'PERMISSIVE' AND cmd <> 'SELECT'
       AND roles && ARRAY['public', 'anon']::name[]
       AND (coalesce(qual, '') = 'true' OR coalesce(with_check, '') = 'true')
       AND NOT (tablename = 'quiz_funnel_events' AND cmd = 'INSERT')
  LOOP
    RAISE WARNING 'anyone may % on public.% through the policy "%" — no migration creates it: review it', p.cmd, p.tablename, p.policyname;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
