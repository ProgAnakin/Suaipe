-- Staff can send again an e-mail that failed.
--
-- When the e-mail provider refused a lead's e-mail (quota, outage) or the function was down, the customer left with nothing
-- and staff could only look at the word FAILED. resend_session_email() repeats, for one lead, the call the INSERT webhook
-- makes: same URL, same headers, read from the trigger itself — so the secret stays in one place and never reaches a browser.
-- on-session-created then asks begin_session_email() for permission, as for any delivery: this can never send a second
-- e-mail or a second code. Needs 20261224000001; no Edge Function changes.

-- The reasons not to send, in one place, for both functions. NULL = nothing stands in the way.
CREATE OR REPLACE FUNCTION private.session_email_obstacle(s public.quiz_sessions, p_skip_limit boolean DEFAULT false)
RETURNS text
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN s.email_sent THEN 'already_sent'
    WHEN s.email_reserved_at > clock_timestamp() - interval '5 minutes' THEN 'in_progress'
    WHEN s.created_at < clock_timestamp() - interval '24 hours' THEN 'expired' -- too late to act on what they saw in the store
    WHEN NOT p_skip_limit AND EXISTS (
      SELECT 1 FROM public.quiz_sessions o
       WHERE lower(btrim(o.email)) = lower(btrim(s.email)) AND o.id <> s.id
         AND (   (o.email_sent     AND greatest(o.created_at, o.email_reserved_at) > clock_timestamp() - interval '1 hour')
              OR (NOT o.email_sent AND o.email_reserved_at > clock_timestamp() - interval '5 minutes'))
    ) THEN 'rate_limited'
  END
$$;
REVOKE ALL ON FUNCTION private.session_email_obstacle(public.quiz_sessions, boolean) FROM PUBLIC, anon, authenticated;

-- Same behaviour as in 20261224000001; only the conditions moved to the function above.
CREATE OR REPLACE FUNCTION public.begin_session_email(
  p_session_id uuid,
  p_code       text,
  p_discount   integer,
  p_skip_limit boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s         public.quiz_sessions%ROWTYPE;
  v_address text;
  v_reason  text;
BEGIN
  SELECT lower(btrim(email)) INTO v_address FROM public.quiz_sessions WHERE id = p_session_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('send', false, 'code', NULL, 'reason', 'unknown_session');
  END IF;

  -- one decision at a time per ADDRESS: two different leads of one person must see each other
  PERFORM pg_advisory_xact_lock(hashtextextended('session-email:' || v_address, 0));
  SELECT * INTO s FROM public.quiz_sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('send', false, 'code', NULL, 'reason', 'unknown_session');
  END IF;

  v_reason := private.session_email_obstacle(s, p_skip_limit);

  -- (rate_limited: the code is still stored, staff find it in /manager)
  IF v_reason IS NULL OR v_reason = 'rate_limited' THEN
    UPDATE public.quiz_sessions
       SET discount_code     = coalesce(s.discount_code, p_code),
           discount_percent  = CASE WHEN s.discount_code IS NULL THEN p_discount ELSE s.discount_percent END,
           email_reserved_at = CASE WHEN v_reason IS NULL THEN clock_timestamp() ELSE s.email_reserved_at END
     WHERE id = s.id
    RETURNING discount_code INTO s.discount_code;
  END IF;

  RETURN jsonb_build_object('send', v_reason IS NULL, 'code', s.discount_code, 'reason', coalesce(v_reason, 'reserved'));
END;
$$;
REVOKE ALL ON FUNCTION public.begin_session_email(uuid, text, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_session_email(uuid, text, integer, boolean) TO service_role;

-- Answers 'queued' (the function has been called; `email_sent` turns true when the provider accepts), or why not:
-- already_sent, in_progress, expired, rate_limited, unknown_session, not_configured (no webhook to repeat).
CREATE OR REPLACE FUNCTION public.resend_session_email(p_session_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role     text;
  v_store    text;
  s          public.quiz_sessions%ROWTYPE;
  v_obstacle text;
  v_args     text[];
BEGIN
  PERFORM private.require_mfa();
  SELECT sr.role, sr.store_id INTO v_role, v_store FROM public.store_roles sr WHERE sr.user_id = auth.uid() LIMIT 1;
  IF v_role IS NULL OR v_role NOT IN ('manager', 'consulente_responsabile') THEN
    RAISE EXCEPTION 'permission denied: only managers and store responsibles may resend an e-mail' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO s FROM public.quiz_sessions WHERE id = p_session_id;
  -- somebody else's lead and no lead at all look the same to a store responsible
  IF NOT FOUND OR (v_role = 'consulente_responsabile' AND s.store_id IS DISTINCT FROM v_store) THEN
    RETURN 'unknown_session';
  END IF;

  v_obstacle := private.session_email_obstacle(s);
  IF v_obstacle IS NOT NULL THEN
    RETURN v_obstacle;
  END IF;

  -- the arguments of a Supabase database webhook: url, method, headers, params, timeout (NUL-separated)
  SELECT string_to_array(encode(t.tgargs, 'escape'), '\000') INTO v_args
    FROM pg_trigger t
   WHERE t.tgrelid = 'public.quiz_sessions'::regclass AND NOT t.tgisinternal AND t.tgenabled <> 'D'
     AND t.tgnargs >= 3 AND encode(t.tgargs, 'escape') ~ '^https?://[^\\]+/on-session-created/?\\000'
   LIMIT 1;
  IF v_args IS NULL THEN
    RETURN 'not_configured';
  END IF;

  PERFORM net.http_post(
    url     := v_args[1],
    headers := replace(v_args[3], '\\', '\')::jsonb, -- encode() doubled the backslashes
    body    := jsonb_build_object('type', 'INSERT', 'schema', 'public', 'table', 'quiz_sessions', 'record', to_jsonb(s), 'old_record', NULL),
    timeout_milliseconds := 10000
  );
  RETURN 'queued';
END;
$$;
REVOKE ALL ON FUNCTION public.resend_session_email(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resend_session_email(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
