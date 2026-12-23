-- One lead, one e-mail, one code.
--
-- 1. THE E-MAIL IS RESERVED BEFORE IT IS SENT. on-session-created used to read `email_sent`, build a code, send, and only
--    then write `email_sent = true`: two deliveries of the same event (or two leads for one address in the same second)
--    both read `false`, and the customer got two e-mails with two different codes — the first of which no longer
--    existed. begin_session_email() decides under a lock, for one caller at a time, and hands back the code already
--    stored if there is one. A reservation left behind by a crash expires after 5 minutes.
--
-- 2. A BROWSER MAY NOT CHOOSE `created_at`. Every limit counts recent rows (5 per address per hour, 120 per minute, one
--    e-mail per hour): a lead dated the day before yesterday was invisible to all of them, so anyone holding the public key
--    could have somebody else's inbox flooded. The kiosk never sends the column.
--
-- Additive: the previous Edge Function keeps working with it. Apply it BEFORE deploying the new one, which needs the function below.

ALTER TABLE public.quiz_sessions ADD COLUMN IF NOT EXISTS email_reserved_at timestamptz;
COMMENT ON COLUMN public.quiz_sessions.email_reserved_at IS
  'When on-session-created last started sending this lead''s e-mail; NULL = never, or the provider refused it. Server-owned.';

DROP POLICY IF EXISTS quiz_sessions_insert_public ON public.quiz_sessions;
CREATE POLICY quiz_sessions_insert_public ON public.quiz_sessions
  FOR INSERT TO anon, authenticated
  WITH CHECK (
        email IS NOT NULL
    AND char_length(btrim(email)) BETWEEN 3 AND 254
    AND match_percent BETWEEN 0 AND 100
    AND char_length(btrim(matched_product_id)) BETWEEN 1 AND 100
    -- columns only the server may fill
    AND created_at        = now()
    AND email_reserved_at IS NULL
    AND email_sent        = false
    AND discount_code     IS NULL
    AND code_redeemed     = false
    AND code_redeemed_at  IS NULL
    AND email_opened_at   IS NULL
    AND email_clicked_at  IS NULL
    -- GDPR art. 7(1): no lead without a consent record
    AND consent_given_at  IS NOT NULL
    AND consent_given_at  <= now() + interval '5 minutes'
    AND (discount_percent IS NULL OR discount_percent BETWEEN 0 AND 99)
    AND char_length(coalesce(product_name,  '')) <= 300
    AND char_length(coalesce(product_price, '')) <= 50
    AND char_length(coalesce(product_image, '')) <= 2000
    AND char_length(coalesce(product_video, '')) <= 2000
    AND pg_column_size(answers) <= 4096
  );

-- Answers {send, code, reason}. `send` is true for exactly one caller; `code` is the code of this lead whoever asks.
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

  IF s.email_sent THEN
    v_reason := 'already_sent';
  ELSIF s.email_reserved_at > clock_timestamp() - interval '5 minutes' THEN
    v_reason := 'in_progress';
  ELSIF s.created_at < clock_timestamp() - interval '24 hours' THEN
    v_reason := 'expired'; -- the e-mail promises a code that is good for 24 hours
  ELSIF NOT p_skip_limit AND EXISTS (
    SELECT 1 FROM public.quiz_sessions o
     WHERE lower(btrim(o.email)) = v_address AND o.id <> s.id
       AND (   (o.email_sent     AND greatest(o.created_at, o.email_reserved_at) > clock_timestamp() - interval '1 hour')
            OR (NOT o.email_sent AND o.email_reserved_at > clock_timestamp() - interval '5 minutes'))
  ) THEN
    v_reason := 'rate_limited'; -- the code is still stored: staff find it in /manager
  END IF;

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

NOTIFY pgrst, 'reload schema';
