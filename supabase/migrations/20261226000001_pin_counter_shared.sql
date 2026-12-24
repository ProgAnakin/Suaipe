-- One counter for every staff-PIN guess, whichever door it comes through.
--
-- 1. verify_staff_pin counted the failures first and wrote its own afterwards: guesses fired at the same instant all read
--    the old count. Measured on a local database: 80 simultaneous guesses, up to 79 evaluated, with a limit of 20.
--    They now queue behind a lock.
-- 2. With the STAFF_PIN secret set, the Edge Function compares the PIN itself and counted failures only in its own
--    memory: a cold start, a second instance or a redeploy forgot them. It now records each attempt here through
--    record_staff_pin_attempt, and obeys the answer.
--
-- Safe to apply before the function is redeployed (the old one calls verify_staff_pin, whose signature and answers are
-- unchanged) and after (the new one falls back to its own memory while this function does not exist).

-- Seconds the caller still has to wait; 0 = may try. Holds the queue until the transaction ends, so that the attempt it
-- allows is written before the next caller counts. VOLATILE on purpose: every count must see what was just committed.
CREATE OR REPLACE FUNCTION private.pin_lock_seconds(p_client_id text, p_ip text)
RETURNS int
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
  w_client interval := interval '2 minutes';   m_client int := 3;
  w_ip     interval := interval '10 minutes';  m_ip     int := 10;
  w_global interval := interval '5 minutes';   m_global int := 20;
  v_count  int;
  v_last   timestamptz;
  v_locked int := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('staff_pin_attempts', 0));

  SELECT count(*), max(l.created_at) INTO v_count, v_last
    FROM public.admin_access_log l
   WHERE l.client_id = p_client_id AND NOT l.success AND l.created_at > now() - w_client;
  IF v_count >= m_client THEN
    v_locked := GREATEST(v_locked, 1, EXTRACT(EPOCH FROM (v_last + w_client - now()))::int);
  END IF;

  IF p_ip IS NOT NULL THEN
    SELECT count(*), max(l.created_at) INTO v_count, v_last
      FROM public.admin_access_log l
     WHERE l.ip_address = p_ip AND NOT l.success AND l.created_at > now() - w_ip;
    IF v_count >= m_ip THEN
      v_locked := GREATEST(v_locked, 1, EXTRACT(EPOCH FROM (v_last + w_ip - now()))::int);
    END IF;
  END IF;

  SELECT count(*), max(l.created_at) INTO v_count, v_last
    FROM public.admin_access_log l
   WHERE NOT l.success AND l.created_at > now() - w_global;
  IF v_count >= m_global THEN
    v_locked := GREATEST(v_locked, 1, EXTRACT(EPOCH FROM (v_last + w_global - now()))::int);
  END IF;

  RETURN v_locked;
END;
$$;
REVOKE ALL ON FUNCTION private.pin_lock_seconds(text, text) FROM PUBLIC;

-- Same signature, same answers, same limits as 20261011000001.
CREATE OR REPLACE FUNCTION public.verify_staff_pin(
  pin_input  text,
  client_id  text DEFAULT 'default',
  user_agent text DEFAULT '',
  ip_address text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = extensions, public
AS $$
DECLARE
  headers      json;
  v_client_id  text := left(coalesce(nullif(btrim(verify_staff_pin.client_id), ''), 'default'), 200);
  v_ip         text;
  stored_hash  text;
  pin_valid    boolean;
  v_locked     int;
BEGIN
  headers := COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::json;

  -- the address the gateway saw; only the Edge Function (service_role) may name one
  IF auth.role() = 'service_role' THEN
    v_ip := NULLIF(btrim(verify_staff_pin.ip_address), '');
  ELSE
    v_ip := COALESCE(
      NULLIF(btrim(headers ->> 'cf-connecting-ip'), ''),
      NULLIF(btrim(headers ->> 'x-real-ip'), ''),
      NULLIF(btrim(regexp_replace(COALESCE(headers ->> 'x-forwarded-for', ''), '^.*,', '')), '')
    );
  END IF;
  v_ip := left(v_ip, 100);

  v_locked := private.pin_lock_seconds(v_client_id, v_ip);
  IF v_locked > 0 THEN
    RETURN jsonb_build_object('valid', false, 'locked_seconds', v_locked);
  END IF;

  SELECT value INTO stored_hash FROM public.app_config WHERE key = 'staff_pin_hash';
  IF stored_hash IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'locked_seconds', 0);
  END IF;

  pin_valid := (extensions.crypt(left(coalesce(pin_input, ''), 200), stored_hash) = stored_hash);

  INSERT INTO public.admin_access_log (client_id, user_agent, ip_address, success)
  VALUES (v_client_id, left(NULLIF(verify_staff_pin.user_agent, ''), 500), v_ip, pin_valid);

  RETURN jsonb_build_object('valid', pin_valid, 'locked_seconds', 0);
END;
$$;

-- For the Edge Function only: it has already compared the PIN with its own secret and says how that went. Never let a
-- browser call this — "the PIN was right" is an argument here.
CREATE OR REPLACE FUNCTION public.record_staff_pin_attempt(
  p_secret_valid boolean,
  p_client_id    text DEFAULT 'default',
  p_user_agent   text DEFAULT '',
  p_ip_address   text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_client_id text := left(coalesce(nullif(btrim(p_client_id), ''), 'default'), 200);
  v_ip        text := left(nullif(btrim(p_ip_address), ''), 100);
  v_valid     boolean := coalesce(p_secret_valid, false);
  v_locked    int;
BEGIN
  v_locked := private.pin_lock_seconds(v_client_id, v_ip);
  IF v_locked > 0 THEN -- a right PIN included: otherwise the lockout would tell which guess was the right one
    RETURN jsonb_build_object('valid', false, 'locked_seconds', v_locked);
  END IF;

  INSERT INTO public.admin_access_log (client_id, user_agent, ip_address, success)
  VALUES (v_client_id, left(nullif(p_user_agent, ''), 500), v_ip, v_valid);

  RETURN jsonb_build_object('valid', v_valid, 'locked_seconds', 0);
END;
$$;
REVOKE ALL ON FUNCTION public.record_staff_pin_attempt(boolean, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_staff_pin_attempt(boolean, text, text, text) TO service_role;

NOTIFY pgrst, 'reload schema';
