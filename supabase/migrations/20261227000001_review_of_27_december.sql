-- What the review of 27 December 2026 found in the database (docs/qa/REVISAO-14-AGENTES.md). Safe to run twice; every function keeps its
-- signature, so kiosks and dashboards that are already open go on working.

-- 1. A FLOOD MUST NOT COST A CUSTOMER THEIR PLACE ----------------------------------------------------------------------
-- The system-wide limit (120 leads a minute, all stores together) was raised like a mistake of the customer's: PostgREST answers
-- 400 to a plain exception, the kiosk takes a 4xx as a refusal and does not keep the lead. Anyone with the public key could
-- therefore make every shop lose its leads with two requests a second. SQLSTATE 53400 is answered with 503: "later", which
-- the kiosk tries again and then keeps on the device until it can deliver. The limit per address stays a refusal.
CREATE OR REPLACE FUNCTION public.check_email_insert_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF (
    SELECT COUNT(*) FROM public.quiz_sessions
     WHERE lower(btrim(email)) = lower(btrim(NEW.email)) AND created_at > now() - INTERVAL '1 hour'
  ) >= 5 THEN
    RAISE EXCEPTION 'Too many requests for this email. Try again later.';
  END IF;

  IF (SELECT COUNT(*) FROM public.quiz_sessions WHERE created_at > now() - INTERVAL '1 minute') >= 120 THEN
    RAISE EXCEPTION 'Too many requests. Try again in a moment.' USING ERRCODE = '53400';
  END IF;

  -- An iPad whose clock runs fast dated the consent in the future and lost EVERY lead (refused by the policy that reads this column).
  -- The consent was given a moment ago: the server's clock says when. (Never LEAST(): it would invent a consent out of a NULL.)
  IF NEW.consent_given_at > now() AND NEW.consent_given_at < now() + INTERVAL '2 days' THEN
    NEW.consent_given_at := now();
  END IF;
  RETURN NEW;
END;
$$;

-- 2. THE FUNNEL HAS A LIMIT TOO -------------------------------------------------------------------------------------------
-- The events of a visit are written by the public key and had no limit at all: one request could add thousands. 300 of a kind
-- in a minute is far above what the stores can produce (they are limited to 120 leads). (idx_funnel_event_type serves the count.)
CREATE OR REPLACE FUNCTION public.funnel_event_server_time()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF (
    SELECT COUNT(*) FROM public.quiz_funnel_events
     WHERE event_type = NEW.event_type AND created_at > now() - INTERVAL '1 minute'
  ) >= 300 THEN
    RAISE EXCEPTION 'Too many requests. Try again in a moment.' USING ERRCODE = '53400';
  END IF;
  NEW.created_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.funnel_event_server_time() FROM PUBLIC, anon, authenticated;

-- 3. THE HISTORY SAYS WHO AND WHEN BY ITSELF ------------------------------------------------------------------------------
-- An entry's author e-mail, time and store were whatever the browser sent: a member of staff could date an entry last month and sign
-- it with a colleague's address. The database now writes them, and only those who can change something may write.
CREATE OR REPLACE FUNCTION public.audit_log_stamp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'auth' AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN -- (no signed-in user: the SQL editor, a restore)
    IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'an entry is written in one''s own name' USING ERRCODE = '42501';
    END IF;
    NEW.user_email := (SELECT u.email FROM auth.users u WHERE u.id = auth.uid());
    NEW.created_at := now();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.audit_log_stamp() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS audit_log_stamp ON public.manager_audit_log;
CREATE TRIGGER audit_log_stamp BEFORE INSERT ON public.manager_audit_log FOR EACH ROW EXECUTE FUNCTION public.audit_log_stamp();

DROP POLICY IF EXISTS "audit_log_insert_authenticated" ON public.manager_audit_log;
CREATE POLICY "audit_log_insert_authenticated" ON public.manager_audit_log FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.store_roles sr
       WHERE sr.user_id = auth.uid()
         AND (sr.role = 'manager' OR (sr.role = 'consulente_responsabile' AND sr.store_id = manager_audit_log.store_id))
    )
  );

-- 4. A USED CODE STAYS USED -------------------------------------------------------------------------------------------------
-- A store responsible could set code_redeemed back to false with a direct UPDATE. The only way is mark_code_redeemed(), which goes one way.
DROP POLICY IF EXISTS "managers_can_redeem_codes" ON public.quiz_sessions;
REVOKE UPDATE ON public.quiz_sessions FROM anon, authenticated;
REVOKE UPDATE (code_redeemed, code_redeemed_at) ON public.quiz_sessions FROM anon, authenticated;

-- …and it is for those who see the leads: a consulente only reads the training guides
CREATE OR REPLACE FUNCTION public.mark_code_redeemed(p_session_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' SET row_security TO 'off' AS $$
DECLARE
  rows_updated   integer;
  v_caller_role  text;
  v_caller_store text;
BEGIN
  PERFORM private.require_mfa();
  SELECT sr.role, sr.store_id INTO v_caller_role, v_caller_store FROM public.store_roles sr WHERE sr.user_id = auth.uid() LIMIT 1;
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('manager', 'consulente_responsabile') THEN
    RAISE EXCEPTION 'permission denied: only managers and store responsibles may mark a code as used';
  END IF;
  IF v_caller_role = 'consulente_responsabile'
     AND (SELECT store_id FROM public.quiz_sessions WHERE id = p_session_id) IS DISTINCT FROM v_caller_store THEN
    RAISE EXCEPTION 'permission denied: session does not belong to your store';
  END IF;

  UPDATE public.quiz_sessions SET code_redeemed = TRUE, code_redeemed_at = now() WHERE id = p_session_id AND code_redeemed = FALSE;
  GET DIAGNOSTICS rows_updated = ROW_COUNT;
  RETURN rows_updated;
END;
$$;

-- 5. THE COOLDOWN SAYS THE SAME AS THE E-MAIL FUNCTION -------------------------------------------------------------------------
-- In the last three minutes of the hour "hours remaining" was rounded to 0.0, which the kiosk reads as "come in"; and an e-mail
-- resent late was not counted. In both cases the visitor answered eight questions and got no e-mail.
CREATE OR REPLACE FUNCTION public.check_email_cooldown(p_email text)
RETURNS TABLE(in_cooldown boolean, hours_remaining numeric) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_session_key text := md5(lower(btrim(p_email)) || date_trunc('hour', now())::text);
  v_last        timestamptz;
BEGIN
  IF (SELECT count(*) FROM public.cooldown_check_log WHERE session_key = v_session_key AND created_at > now() - interval '10 minutes') >= 10 THEN
    RETURN QUERY SELECT false, 0::numeric;
    RETURN;
  END IF;
  INSERT INTO public.cooldown_check_log (session_key) VALUES (v_session_key);
  DELETE FROM public.cooldown_check_log WHERE created_at < now() - interval '1 hour';

  SELECT max(greatest(qs.created_at, CASE WHEN qs.email_sent THEN qs.email_reserved_at END)) INTO v_last
    FROM public.quiz_sessions qs
   WHERE lower(btrim(qs.email)) = lower(btrim(p_email)) AND qs.created_at > now() - interval '25 hours'; -- (a lead can be resent for 24 hours)

  IF v_last > now() - interval '1 hour' THEN
    RETURN QUERY SELECT true, greatest(0.1, round(extract(epoch FROM (v_last + interval '1 hour' - now())) / 3600, 1))::numeric;
  ELSE
    RETURN QUERY SELECT false, 0::numeric;
  END IF;
END;
$$;

-- 6. THERE IS ALWAYS A MANAGER ------------------------------------------------------------------------------------------------
-- The last manager could demote themselves; only the SQL editor could give the role back.
CREATE OR REPLACE FUNCTION public.keep_one_manager()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND OLD.role = 'manager' AND (TG_OP = 'DELETE' OR NEW.role <> 'manager') THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('store_roles:manager', 0)); -- two managers demoting each other at the same moment
    IF NOT EXISTS (SELECT 1 FROM public.store_roles WHERE role = 'manager' AND id <> OLD.id) THEN
      RAISE EXCEPTION 'this is the last manager: give the role to somebody else first' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
REVOKE ALL ON FUNCTION public.keep_one_manager() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS keep_one_manager ON public.store_roles;
CREATE TRIGGER keep_one_manager BEFORE UPDATE OR DELETE ON public.store_roles FOR EACH ROW EXECUTE FUNCTION public.keep_one_manager();

-- 7. A PRODUCT TAKES ITS SETTINGS WITH IT ----------------------------------------------------------------------------------------
-- Deleting a product left each store's price, pause and "hidden everywhere" behind: a new product with the same id was born hidden,
-- paused and at the old price.
CREATE OR REPLACE FUNCTION public.forget_deleted_product()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  DELETE FROM public.product_settings WHERE product_id = OLD.id;
  DELETE FROM public.product_global_status WHERE product_id = OLD.id;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.forget_deleted_product() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS forget_deleted_product ON public.custom_products;
CREATE TRIGGER forget_deleted_product AFTER DELETE ON public.custom_products FOR EACH ROW EXECUTE FUNCTION public.forget_deleted_product();

-- 8. "HIDDEN IN ALL STORES" IS NO SECRET --------------------------------------------------------------------------------------------
-- The kiosk (anon) reads it and so does a manager, but not a store responsible, who saw a product as active that no customer can see.
DROP POLICY IF EXISTS "staff read global status" ON public.product_global_status;
CREATE POLICY "staff read global status" ON public.product_global_status FOR SELECT TO authenticated USING (true);
