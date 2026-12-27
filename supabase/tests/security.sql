-- Behavioural security tests: attack the schema built from supabase/migrations as every role
-- (anon, a role-less user, consulente, consulente_responsabile, manager, service_role) and check
-- what each may read, write, delete and call. Run with supabase/tests/run.sh.
-- Each check records PASS/FAIL in qa.results; the runner exits non-zero if any failed.
\set ON_ERROR_STOP off
\o /dev/null
DROP SCHEMA IF EXISTS qa CASCADE;
CREATE SCHEMA qa;
CREATE TABLE qa.results(n serial, name text, expected text, actual text, ok boolean);

CREATE FUNCTION qa.as_user(p_role text, p_uid uuid, p_sql text, p_headers text DEFAULT '{}') RETURNS text LANGUAGE plpgsql AS $$
DECLARE n bigint; res text; claims text;
BEGIN
  -- `aal` is what Supabase puts in a signed-in user's token: aal1 = password only, aal2 = password + TOTP.
  -- qa.aal (default aal2) lets mfa.sql and the second, switch-ON pass vary it; 'none' = a token without the claim.
  claims := (jsonb_build_object('sub', p_uid, 'role', p_role)
             || CASE coalesce(nullif(current_setting('qa.aal', true), ''), 'aal2')
                  WHEN 'none' THEN '{}'::jsonb
                  ELSE jsonb_build_object('aal', coalesce(nullif(current_setting('qa.aal', true), ''), 'aal2'))
                END)::text;
  PERFORM set_config('request.jwt.claims', claims, true);
  PERFORM set_config('request.headers', p_headers, true);
  EXECUTE format('SET LOCAL ROLE %I', p_role);
  BEGIN
    EXECUTE p_sql;
    GET DIAGNOSTICS n = ROW_COUNT;
    res := 'ok rows=' || n;
  EXCEPTION WHEN others THEN
    res := 'ERROR ' || SQLSTATE || ': ' || left(SQLERRM, 90);
  END;
  RESET ROLE;
  PERFORM set_config('request.headers', '', true);
  RETURN res;
END $$;

CREATE FUNCTION qa.check(p_name text, p_expected text, p_actual text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO qa.results(name, expected, actual, ok) VALUES (p_name, p_expected, p_actual, p_actual LIKE p_expected || '%');
$$;

-- fixtures ------------------------------------------------------------------------------------
INSERT INTO auth.users(id, email) VALUES
 ('11111111-1111-4111-8111-111111111111','manager@example.com'),
 ('22222222-2222-4222-8222-222222222222','resp@example.com'),
 ('33333333-3333-4333-8333-333333333333','cons@example.com'),
 ('44444444-4444-4444-8444-444444444444','nobody@example.com');
INSERT INTO public.store_roles(user_id, role, store_id) VALUES
 ('11111111-1111-4111-8111-111111111111','manager',NULL),
 ('22222222-2222-4222-8222-222222222222','consulente_responsabile','milano'),
 ('33333333-3333-4333-8333-333333333333','consulente',NULL);
INSERT INTO public.quiz_sessions(id,email,matched_product_id,match_percent,store_id,nome,cognome,created_at,email_sent,discount_code)
VALUES
 ('aaaaaaaa-0000-4000-8000-000000000001','old1@example.com','p1',80,'milano','Old','One', now()-interval '10 days', true,'SUP-AAAAAAA105'),
 ('aaaaaaaa-0000-4000-8000-000000000002','old2@example.com','p1',80,'lisboa','Old','Two', now()-interval '10 days', true,'SUP-AAAAAAA205'),
 ('aaaaaaaa-0000-4000-8000-000000000003','new1@example.com','p1',80,'milano','New','One', now(), true,'SUP-AAAAAAA305'),
 ('aaaaaaaa-0000-4000-8000-000000000004','new2@example.com','p1',80,'lisboa','New','Two', now(), true,'SUP-AAAAAAA405');
CREATE TABLE qa.fixtures AS SELECT * FROM public.quiz_sessions;
CREATE FUNCTION qa.restore() RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.quiz_sessions SELECT * FROM qa.fixtures f WHERE f.id NOT IN (SELECT id FROM public.quiz_sessions);
$$;

\set M '''11111111-1111-4111-8111-111111111111'''
\set R '''22222222-2222-4222-8222-222222222222'''
\set C '''33333333-3333-4333-8333-333333333333'''
\set X '''44444444-4444-4444-8444-444444444444'''

-- 1. anonymous writes to quiz_sessions ---------------------------------------------------------
-- the exact payload the kiosk sends (src/pages/Index.tsx handleClaim), with the client-chosen id
SELECT qa.check('kiosk: the normal claim payload is accepted', 'ok rows=1',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(id,email,answers,matched_product_id,match_percent,email_sent,nome,cognome,store_id,product_name,product_price,product_image,product_video,discount_percent,language,consent_given_at) VALUES ('bbbbbbbb-0000-4000-8000-000000000001','ok@example.com','{"1":true,"2":false}','p1',70,false,'Ok','Lead','milano','Prod','€10,00','https://suaipe.vercel.app/products/p1.png',NULL,5,'en',now())$q$));
SELECT qa.check('kiosk: the retry of the SAME claim id hits the primary key (23505), not a second row', 'ERROR 23505',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(id,email,answers,matched_product_id,match_percent,email_sent,nome,cognome,store_id,product_name,product_price,product_image,product_video,discount_percent,language,consent_given_at) VALUES ('bbbbbbbb-0000-4000-8000-000000000001','ok@example.com','{"1":true,"2":false}','p1',70,false,'Ok','Lead','milano','Prod','€10,00','https://suaipe.vercel.app/products/p1.png',NULL,5,'en',now())$q$));
SELECT qa.check('kiosk: a manager-set 30 % discount is accepted', 'ok rows=1',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,discount_percent,consent_given_at) VALUES ('thirty@example.com','p1',70,'milano',30,now())$q$));
SELECT qa.check('anon: cannot read leads', 'ok rows=0', qa.as_user('anon', NULL, $q$SELECT * FROM public.quiz_sessions$q$));
SELECT qa.check('anon: cannot update leads', 'ERROR 42501', qa.as_user('anon', NULL, $q$UPDATE public.quiz_sessions SET nome='x'$q$));
SELECT qa.check('anon: cannot delete leads (0 rows)', 'ok rows=0', qa.as_user('anon', NULL, $q$DELETE FROM public.quiz_sessions$q$));
SELECT qa.check('anon: FORGED discount_percent=90 is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,discount_percent,consent_given_at) VALUES ('forge1@example.com','p1',70,'milano',90 + 9 + 1,now())$q$));
SELECT qa.check('anon: FORGED discount_percent=999 is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,discount_percent,consent_given_at) VALUES ('forge2@example.com','p1',70,'milano',999,now())$q$));
SELECT qa.check('anon: FORGED negative discount is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,discount_percent,consent_given_at) VALUES ('forge2b@example.com','p1',70,'milano',-5,now())$q$));
SELECT qa.check('anon: a pre-made discount_code is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,discount_code,consent_given_at) VALUES ('forge3@example.com','p1',70,'milano','SUP-FORGED0090',now())$q$));
SELECT qa.check('anon: a pre-made code marked as already e-mailed is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,discount_code,email_sent,consent_given_at) VALUES ('forge3b@example.com','p1',70,'milano','SUP-FORGED0191',true,now())$q$));
SELECT qa.check('anon: email_sent=true is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,email_sent,consent_given_at) VALUES ('forge4@example.com','p1',70,'milano',true,now())$q$));
SELECT qa.check('anon: code_redeemed=true is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,code_redeemed,consent_given_at) VALUES ('forge5@example.com','p1',70,'milano',true,now())$q$));
SELECT qa.check('anon: a lead without a consent record is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id) VALUES ('noconsent@example.com','p1',70,'milano')$q$));
SELECT qa.check('anon: a consent timestamp from next year is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at) VALUES ('future@example.com','p1',70,'milano',now()+interval '1 year')$q$));
SELECT qa.check('kiosk: an iPad whose clock runs three hours fast does not lose its leads', 'ok rows=1',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at) VALUES ('fastclock@example.com','p1',70,'milano',now()+interval '3 hours')$q$));
SELECT qa.check('…and the consent carries the time of the server', 'true',
  (SELECT (consent_given_at <= now())::text FROM public.quiz_sessions WHERE email = 'fastclock@example.com'));
SELECT qa.check('anon: a 10 MB product_name is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,product_name,consent_given_at) VALUES ('big@example.com','p1',70,'milano',repeat('x',10000000),now())$q$));
SELECT qa.check('anon: a 5000-char name is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,nome,consent_given_at) VALUES ('long@example.com','p1',70,'milano',repeat('n',5000),now())$q$));
SELECT qa.check('anon: a 300-char e-mail is refused', 'ERROR',
  qa.as_user('anon', NULL, format($q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at) VALUES (%L,'p1',70,'milano',now())$q$, repeat('a',290)||'@example.com')));
SELECT qa.check('anon: an oversized answers blob is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,answers,consent_given_at) VALUES ('blob@example.com','p1',70,'milano',(SELECT jsonb_object_agg(g::text, true) FROM generate_series(1,2000) g),now())$q$));
SELECT qa.check('anon: a malformed store id is refused', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at) VALUES ('store@example.com','p1',70,'DROP TABLE;--',now())$q$));

-- 2. destructive / privileged RPCs ---------------------------------------------------------------
SELECT qa.check('purge: anon is refused', 'ERROR', qa.as_user('anon', NULL, $q$SELECT public.purge_sessions_older_than(1)$q$));
SELECT qa.restore();
SELECT qa.check('purge: a role-less authenticated user is refused', 'ERROR', qa.as_user('authenticated', :X::uuid, $q$SELECT public.purge_sessions_older_than(1)$q$));
SELECT qa.restore();
SELECT qa.check('purge: the lowest role (consulente) is refused', 'ERROR', qa.as_user('authenticated', :C::uuid, $q$SELECT public.purge_sessions_older_than(1)$q$));
SELECT qa.restore();
SELECT qa.check('purge: a store responsible may NOT purge every store', 'ERROR', qa.as_user('authenticated', :R::uuid, $q$SELECT public.purge_sessions_older_than(7)$q$));
SELECT qa.restore();
SELECT qa.check('purge: a store responsible may NOT purge another store', 'ERROR', qa.as_user('authenticated', :R::uuid, $q$SELECT public.purge_sessions_older_than(7, 'lisboa')$q$));
SELECT qa.restore();
SELECT qa.check('purge: nothing was deleted by the refused calls', '4',
  (SELECT count(*)::text FROM public.quiz_sessions WHERE id::text LIKE 'aaaaaaaa%'));
SELECT qa.check('purge: a store responsible may purge their own store', 'ok rows=1',
  qa.as_user('authenticated', :R::uuid, $q$SELECT public.purge_sessions_older_than(7, 'milano')$q$));
SELECT qa.check('  …and only the old lead of THAT store went', '0:1',
  (SELECT (SELECT count(*) FROM public.quiz_sessions WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001')::text || ':' || (SELECT count(*) FROM public.quiz_sessions WHERE id = 'aaaaaaaa-0000-4000-8000-000000000002')::text));
SELECT qa.restore();
SELECT qa.check('purge: a manager may purge one store', 'ok rows=1', qa.as_user('authenticated', :M::uuid, $q$SELECT public.purge_sessions_older_than(7, 'lisboa')$q$));
SELECT qa.restore();
SELECT qa.check('purge: a manager may purge all stores', 'ok rows=1', qa.as_user('authenticated', :M::uuid, $q$SELECT public.purge_sessions_older_than(7)$q$));
SELECT qa.check('  …both old leads are gone, the fresh ones stay', '0:2',
  (SELECT (SELECT count(*) FROM public.quiz_sessions WHERE id IN ('aaaaaaaa-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000002'))::text || ':' || (SELECT count(*) FROM public.quiz_sessions WHERE id IN ('aaaaaaaa-0000-4000-8000-000000000003','aaaaaaaa-0000-4000-8000-000000000004'))::text));
SELECT qa.restore();

SELECT qa.check('mark_code_redeemed: anon is refused', 'ERROR', qa.as_user('anon', NULL, $q$SELECT public.mark_code_redeemed('aaaaaaaa-0000-4000-8000-000000000003')$q$));
SELECT qa.check('mark_code_redeemed: role-less user is refused', 'ERROR', qa.as_user('authenticated', :X::uuid, $q$SELECT public.mark_code_redeemed('aaaaaaaa-0000-4000-8000-000000000003')$q$));
SELECT qa.check('mark_code_redeemed: a store responsible cannot redeem another store''s code', 'ERROR', qa.as_user('authenticated', :R::uuid, $q$SELECT public.mark_code_redeemed('aaaaaaaa-0000-4000-8000-000000000004')$q$));
SELECT qa.check('mark_code_redeemed: a store responsible may redeem their own store''s code', 'ok rows=1', qa.as_user('authenticated', :R::uuid, $q$SELECT public.mark_code_redeemed('aaaaaaaa-0000-4000-8000-000000000003')$q$));
SELECT qa.check('upsert_store_role_admin: consulente is refused', 'ERROR', qa.as_user('authenticated', :C::uuid, $q$SELECT public.upsert_store_role_admin('nobody@example.com','manager',NULL)$q$));
SELECT qa.check('upsert_store_role_admin: anon is refused', 'ERROR', qa.as_user('anon', NULL, $q$SELECT public.upsert_store_role_admin('nobody@example.com','manager',NULL)$q$));
SELECT qa.check('list_store_roles_admin: a store responsible is refused', 'ERROR', qa.as_user('authenticated', :R::uuid, $q$SELECT * FROM public.list_store_roles_admin()$q$));
SELECT qa.check('purge_audit_log_older_than: a store responsible is refused', 'ERROR', qa.as_user('authenticated', :R::uuid, $q$SELECT public.purge_audit_log_older_than(180)$q$));
SELECT qa.check('purge_audit_log_older_than: anon is refused', 'ERROR', qa.as_user('anon', NULL, $q$SELECT public.purge_audit_log_older_than(180)$q$));
SELECT qa.check('a manager cannot delete their own role (lock-out guard)', 'ERROR',
  qa.as_user('authenticated', :M::uuid, $q$SELECT public.delete_store_role_admin((SELECT id FROM public.store_roles WHERE user_id = '11111111-1111-4111-8111-111111111111'))$q$));

-- 3. who reads which leads -------------------------------------------------------------------------
SELECT qa.check('manager reads the leads of every store', 'ok rows=' || (SELECT count(*) FROM public.quiz_sessions), qa.as_user('authenticated', :M::uuid, $q$SELECT * FROM public.quiz_sessions$q$));
SELECT qa.check('a store responsible reads ONLY their own store', 'ok rows=' || (SELECT count(*) FROM public.quiz_sessions WHERE store_id='milano'), qa.as_user('authenticated', :R::uuid, $q$SELECT * FROM public.quiz_sessions$q$));
SELECT qa.check('consulente reads no customer data', 'ok rows=0', qa.as_user('authenticated', :C::uuid, $q$SELECT * FROM public.quiz_sessions$q$));
SELECT qa.check('a role-less authenticated user reads no customer data', 'ok rows=0', qa.as_user('authenticated', :X::uuid, $q$SELECT * FROM public.quiz_sessions$q$));
SELECT qa.check('a manager cannot UPDATE a lead directly (only the redeem RPC)', 'ERROR 42501', qa.as_user('authenticated', :M::uuid, $q$UPDATE public.quiz_sessions SET nome='hacked'$q$));
SELECT qa.check('a manager cannot DELETE a lead directly (only the purge RPC)', 'ok rows=0', qa.as_user('authenticated', :M::uuid, $q$DELETE FROM public.quiz_sessions$q$));

-- 4. staff PIN -------------------------------------------------------------------------------------
INSERT INTO public.app_config(key, value) VALUES ('staff_pin_hash', extensions.crypt('4821', extensions.gen_salt('bf'))) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
CREATE FUNCTION qa.pin_attempts(n int, rotate_client boolean, p_pin text DEFAULT '0000', p_role text DEFAULT 'anon', p_ip text DEFAULT NULL, p_hdr text DEFAULT '{}') RETURNS text LANGUAGE plpgsql AS $$
DECLARE i int; r jsonb; locked int := 0; shape_ok boolean := true;
BEGIN
  FOR i IN 1..n LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('role', p_role)::text, true);
    PERFORM set_config('request.headers', p_hdr, true);
    EXECUTE format('SET LOCAL ROLE %I', p_role);
    BEGIN
      r := public.verify_staff_pin(p_pin, CASE WHEN rotate_client THEN 'attacker-' || i ELSE 'one-client' END, 'ua', p_ip);
    EXCEPTION WHEN others THEN
      RESET ROLE; RETURN 'ERROR ' || SQLSTATE || ' ' || left(SQLERRM, 80);
    END;
    RESET ROLE;
    IF (r->>'locked_seconds')::int > 0 THEN locked := locked + 1; END IF;
  END LOOP;
  RETURN 'processed without lockout: ' || (n - locked) || ' of ' || n;
END $$;
SELECT qa.check('PIN: the right PIN works for anon', 'processed without lockout: 1 of 1', qa.pin_attempts(1, false, '4821'));
DELETE FROM public.admin_access_log;
SELECT qa.check('PIN: one client is locked after 3 wrong guesses (and gets a JSON answer, not an error)', 'processed without lockout: 3 of 10', qa.pin_attempts(10, false));
DELETE FROM public.admin_access_log;
SELECT qa.check('PIN: sending a fresh client_id every time does NOT defeat the lockout (60 guesses)', 'x', qa.pin_attempts(60, true));
UPDATE qa.results SET expected = '≤ 20 of 60 processed', ok = (CASE WHEN actual LIKE 'ERROR%' THEN false ELSE (regexp_replace(actual, '^\D+(\d+) of \d+$', '\1')::int <= 20) END) WHERE name LIKE 'PIN: sending a fresh%';
DELETE FROM public.admin_access_log;
SELECT qa.check('PIN: after the guess limit even the RIGHT pin is held back (global throttle)', 'x',
  (SELECT qa.pin_attempts(25, true) || ' / then right pin: ' || qa.pin_attempts(1, true, '4821')));
UPDATE qa.results SET expected = 'right pin refused while throttled', ok = (actual LIKE '%then right pin: processed without lockout: 0 of 1') WHERE name LIKE 'PIN: after the guess limit%';
DELETE FROM public.admin_access_log;
SELECT qa.check('PIN: the Edge Function (service_role) forwards the browser''s address; 10 failures from one address lock it', 'x',
  qa.pin_attempts(15, true, '0000', 'service_role', '203.0.113.7'));
UPDATE qa.results SET expected = '≤ 10 of 15 processed', ok = (CASE WHEN actual LIKE 'ERROR%' THEN false ELSE (regexp_replace(actual, '^\D+(\d+) of \d+$', '\1')::int <= 10) END) WHERE name LIKE 'PIN: the Edge Function%';
DELETE FROM public.admin_access_log;
SELECT qa.check('PIN: a browser cannot choose its own address (ip_address argument is ignored for anon)', 'x',
  qa.pin_attempts(15, true, '0000', 'anon', NULL, '{"x-real-ip":"198.51.100.9"}'));
UPDATE qa.results SET expected = '≤ 10 of 15 processed (locked by the gateway-seen address)', ok = (CASE WHEN actual LIKE 'ERROR%' THEN false ELSE (regexp_replace(actual, '^\D+(\d+) of \d+$', '\1')::int <= 10) END) WHERE name LIKE 'PIN: a browser cannot choose%';
DELETE FROM public.admin_access_log;

-- the Edge Function's own path (STAFF_PIN secret): it says how the comparison went, the database counts and decides
SELECT qa.check('PIN: a browser cannot report "the PIN was right" itself', 'ERROR 42501', qa.as_user('anon', NULL, $q$SELECT public.record_staff_pin_attempt(true)$q$));
SELECT qa.check('PIN: …nor can a signed-in manager', 'ERROR 42501', qa.as_user('authenticated', :M::uuid, $q$SELECT public.record_staff_pin_attempt(true)$q$));
SELECT qa.check('PIN: the Edge Function may, and a right PIN is accepted and logged', 'ok rows=1', qa.as_user('service_role', NULL, $q$SELECT 1 FROM public.record_staff_pin_attempt(true, 'ipad', 'ua', '203.0.113.8') r WHERE (r->>'valid')::boolean$q$));
DELETE FROM public.admin_access_log;
CREATE FUNCTION qa.secret_attempts(n int, p_ip text) RETURNS text LANGUAGE sql AS $$
  SELECT 'evaluated ' || count(*) FILTER (WHERE (r->>'locked_seconds')::int = 0) || ' of ' || n
    FROM (SELECT public.record_staff_pin_attempt(false, 'c' || i, 'ua', p_ip) r FROM generate_series(1, n) i) x $$;
SELECT qa.check('PIN: failures the Edge Function reports are counted: 10 from one address lock it', 'evaluated 10 of 15', qa.secret_attempts(15, '203.0.113.7'));
SELECT qa.check('PIN: a locked address is refused even when the secret matched', '{"valid": false} locked',
  (SELECT jsonb_build_object('valid', r->'valid')::text || CASE WHEN (r->>'locked_seconds')::int > 0 THEN ' locked' ELSE '' END FROM public.record_staff_pin_attempt(true, 'new', 'ua', '203.0.113.7') r));
SELECT qa.check('PIN: the two doors share one counter (10 there + 10 here = everyone waits)', 'processed without lockout: 10 of 15', qa.pin_attempts(15, true));
DELETE FROM public.admin_access_log;

SELECT qa.check('PIN: a single verify_staff_pin remains (no weaker overload to pick)', '1', (SELECT count(*)::text FROM pg_proc WHERE proname = 'verify_staff_pin' AND pronamespace = 'public'::regnamespace));
SELECT qa.check('PIN: the 3-argument form the browser fallback uses still works', 'processed without lockout: 1 of 1',
  (SELECT CASE WHEN (public.verify_staff_pin('4821', 'browser-1', 'ua'))->>'valid' = 'true' THEN 'processed without lockout: 1 of 1' ELSE 'rejected' END));
DELETE FROM public.admin_access_log;

-- 5. rate-limit helpers can be abused by anyone -----------------------------------------------------
SELECT qa.check('login attempts: a flood of 200 calls for one victim is capped (≤ 10 rows)', 'x',
  (SELECT count(*)::text FROM (SELECT qa.as_user('anon', NULL, $q$SELECT public.record_login_attempt('Victim@Example.com ', false)$q$) FROM generate_series(1,200)) s));
UPDATE qa.results SET actual = (SELECT count(*)::text FROM public.login_attempts WHERE email = 'victim@example.com'), expected = '≤ 10 stored', ok = ((SELECT count(*) FROM public.login_attempts WHERE email IN ('victim@example.com','Victim@Example.com ')) <= 10) WHERE name LIKE 'login attempts: a flood%';
SELECT qa.check('login attempts: the limiter recognises the address in any case', 'ok rows=1', qa.as_user('anon', NULL, $q$SELECT public.check_login_rate_limit('VICTIM@example.com')$q$));
SELECT qa.check('e-mail cooldown: 12 checks of one address never produce a fake cooldown', 'x',
  (SELECT string_agg(DISTINCT (r), ',') FROM (SELECT (public.check_email_cooldown('victim2@example.com')).in_cooldown::text r FROM generate_series(1,12)) s));
UPDATE qa.results SET expected = 'false', ok = (actual = 'false') WHERE name LIKE 'e-mail cooldown: 12 checks%';

SELECT qa.check('anon has no EXECUTE on the role-admin / purge functions (defence in depth)', 'false',
  (SELECT bool_or(has_function_privilege('anon', f, 'EXECUTE'))::text FROM unnest(ARRAY[
     'public.list_store_roles_admin()'::regprocedure, 'public.upsert_store_role_admin(text,text,text)'::regprocedure,
     'public.delete_store_role_admin(uuid)'::regprocedure, 'public.purge_audit_log_older_than(integer)'::regprocedure,
     'public.purge_sessions_older_than(integer,text)'::regprocedure, 'public.mark_code_redeemed(uuid)'::regprocedure, 'public.resend_session_email(uuid)'::regprocedure,
     'public.get_my_store_role()'::regprocedure]) f));

-- 6. audit trail integrity ---------------------------------------------------------------------------
SELECT qa.check('audit log: a user cannot write an entry in somebody else''s name', 'ERROR',
  qa.as_user('authenticated', :X::uuid, $q$INSERT INTO public.manager_audit_log(user_id,user_email,product_id,action,store_id) VALUES ('11111111-1111-4111-8111-111111111111','manager@example.com','p1','forged','milano')$q$));
SELECT qa.check('audit log: a role-less user cannot write at all', 'ERROR',
  qa.as_user('authenticated', :X::uuid, $q$INSERT INTO public.manager_audit_log(user_id,user_email,product_id,action,store_id) VALUES ('44444444-4444-4444-8444-444444444444','nobody@example.com','p1','noise','milano')$q$));
SELECT qa.check('audit log: a manager can write an entry in their own name', 'ok rows=1',
  qa.as_user('authenticated', :M::uuid, $q$INSERT INTO public.manager_audit_log(user_id,user_email,product_id,action,store_id) VALUES ('11111111-1111-4111-8111-111111111111','manager@example.com','p1','product_toggle','milano')$q$));
SELECT qa.check('audit log: nobody can edit or delete entries', 'ok rows=0', qa.as_user('authenticated', :M::uuid, $q$DELETE FROM public.manager_audit_log$q$));

-- 7. the public catalogue is readable, private tables are not -------------------------------------------
SELECT qa.check('anon reads quiz cards', 'ok rows=', qa.as_user('anon', NULL, $q$SELECT * FROM public.quiz_cards$q$));
SELECT qa.check('anon reads product settings', 'ok rows=', qa.as_user('anon', NULL, $q$SELECT * FROM public.product_settings$q$));
SELECT qa.check('anon cannot read app_config (the PIN hash)', 'ok rows=0', qa.as_user('anon', NULL, $q$SELECT * FROM public.app_config$q$));
SELECT qa.check('a manager cannot read app_config either', 'ok rows=0', qa.as_user('authenticated', :M::uuid, $q$SELECT * FROM public.app_config$q$));
SELECT qa.check('anon cannot read store_roles', 'ok rows=0', qa.as_user('anon', NULL, $q$SELECT * FROM public.store_roles$q$));
SELECT qa.check('anon cannot read the e-mail template', 'ok rows=0', qa.as_user('anon', NULL, $q$SELECT * FROM public.email_template$q$));
SELECT qa.check('anon cannot read the access log', 'ok rows=0', qa.as_user('anon', NULL, $q$SELECT * FROM public.admin_access_log$q$));
SELECT qa.check('anon cannot write the catalogue', 'ERROR 42501', qa.as_user('anon', NULL, $q$INSERT INTO public.custom_products(id,name,description,price,tags,faq,status) VALUES ('evil','x','x','1',ARRAY['audio'],'[]','active')$q$));
SELECT qa.check('a consulente cannot write the catalogue', 'ERROR', qa.as_user('authenticated', :C::uuid, $q$INSERT INTO public.custom_products(id,name,description,price,tags,faq,status) VALUES ('evil','x','x','1',ARRAY['audio'],'[]','active')$q$));
SELECT qa.check('a store responsible cannot write the global catalogue', 'ERROR', qa.as_user('authenticated', :R::uuid, $q$INSERT INTO public.custom_products(id,name,description,price,tags,faq,status) VALUES ('evil','x','x','1',ARRAY['audio'],'[]','active')$q$));
SELECT qa.check('a store responsible can edit their own store''s settings', 'ok rows=1', qa.as_user('authenticated', :R::uuid, $q$INSERT INTO public.product_settings(product_id, store_id, active) VALUES ('p1','milano',true)$q$));
SELECT qa.check('a store responsible cannot edit another store''s settings', 'ERROR', qa.as_user('authenticated', :R::uuid, $q$INSERT INTO public.product_settings(product_id, store_id, active) VALUES ('p1','lisboa',true)$q$));
SELECT qa.check('funnel events: anon may insert', 'ok rows=1', qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_funnel_events(funnel_key,event_type,store_id) VALUES ('a0000000-0000-4000-8000-000000000001','quiz_started','milano')$q$));
INSERT INTO public.quiz_funnel_events(funnel_key,event_type,store_id) VALUES ('a0000000-0000-4000-8000-000000000002','claimed','lisboa');
SELECT qa.check('funnel events: a manager reads every store', 'ok rows=' || (SELECT count(*) FROM public.quiz_funnel_events), qa.as_user('authenticated', :M::uuid, $q$SELECT * FROM public.quiz_funnel_events$q$));
SELECT qa.check('funnel events: a store responsible reads only their own store', 'ok rows=' || (SELECT count(*) FROM public.quiz_funnel_events WHERE store_id = 'milano'), qa.as_user('authenticated', :R::uuid, $q$SELECT * FROM public.quiz_funnel_events$q$));
SELECT qa.check('funnel events: a consulente reads none', 'ok rows=0', qa.as_user('authenticated', :C::uuid, $q$SELECT * FROM public.quiz_funnel_events$q$));
SELECT qa.check('funnel events: anon cannot read', 'ok rows=0', qa.as_user('anon', NULL, $q$SELECT * FROM public.quiz_funnel_events$q$));

-- 8. the e-mail rate limit trigger -------------------------------------------------------------------------
SELECT qa.check('the 6th lead of one address inside an hour is refused', 'ERROR',
  (SELECT string_agg(r, ' | ') FROM (SELECT qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at) VALUES ('flood@example.com','p1',70,'milano',now())$q$) r FROM generate_series(1,6)) s WHERE r LIKE 'ERROR%'));
SELECT qa.check('…and so is the same address typed in another case, with spaces', 'ERROR',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at) VALUES ('FLOOD@Example.COM','p1',70,'milano',now())$q$));

SELECT qa.check('a flood of 150 leads in one minute (distinct addresses) is stopped by the global ceiling', 'x',
  (SELECT count(*) FILTER (WHERE r LIKE 'ERROR%')::text FROM (SELECT qa.as_user('anon', NULL, format($q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at) VALUES (%L,'p1',70,'milano',now())$q$, 'bulk' || g || '@example.com')) r FROM generate_series(1,150) g) s));
UPDATE qa.results SET expected = 'some of the 150 refused', ok = (actual::int > 0) WHERE name LIKE 'a flood of 150%';

-- 9. a fresh install must not ship with somebody's personal name in its customer e-mails -------------------------------
SELECT qa.check('e-mail template defaults carry no personal name (a buyer starts neutral)', '0',
  (SELECT count(*)::text FROM public.email_template WHERE footer_store_name ~* 'annichini' OR sender_name ~* 'annichini'));

-- 10. the public image bucket only takes small, plain raster images ------------------------------------------------------
SELECT qa.check('the image bucket caps a file at 5 MiB', '5242880', (SELECT file_size_limit::text FROM storage.buckets WHERE id = 'product-images'));
SELECT qa.check('…and takes only JPEG, PNG and WebP (no SVG, no HTML)', 'image/jpeg,image/png,image/webp', (SELECT array_to_string(allowed_mime_types, ',') FROM storage.buckets WHERE id = 'product-images'));
SELECT qa.check('…and is still publicly readable (the kiosk loads images by their public URL)', 'true', (SELECT public::text FROM storage.buckets WHERE id = 'product-images'));

-- 11. training guides are for staff (a store_roles row), not for "any authenticated user"; no API role creates objects ------
SELECT qa.check('guides: the seeded catalogue has guides to protect (the next checks are not vacuous)', 'true', (SELECT (count(*) > 0)::text FROM public.product_guides));
SELECT qa.check('guides: anon reads none', 'ok rows=0', qa.as_user('anon', NULL, $q$SELECT * FROM public.product_guides$q$));
SELECT qa.check('guides: a role-less authenticated user reads none', 'ok rows=0', qa.as_user('authenticated', :X::uuid, $q$SELECT * FROM public.product_guides$q$));
SELECT qa.check('guides: a consulente reads them all', 'ok rows=' || (SELECT count(*) FROM public.product_guides), qa.as_user('authenticated', :C::uuid, $q$SELECT * FROM public.product_guides$q$));
SELECT qa.check('guides: a role-less authenticated user reads no guide file either', 'ok rows=0', qa.as_user('authenticated', :X::uuid, $q$SELECT * FROM public.product_guide_files$q$));
SELECT qa.check('guides: a consulente cannot write a guide', 'ok rows=0', qa.as_user('authenticated', :C::uuid, $q$UPDATE public.product_guides SET product_name = 'x'$q$));
SELECT qa.check('no API role may create objects in the public schema', 'false', (SELECT bool_or(has_schema_privilege(r, 'public', 'CREATE'))::text FROM unnest(ARRAY['anon', 'authenticated']) AS r));

-- 12. the public surface cannot be turned against the people behind it -------------------------------------------------
-- the funnel's clock is the database's
SELECT qa.check('funnel events: a visitor cannot back-date an event', 'ok rows=1',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_funnel_events(funnel_key,event_type,store_id,created_at) VALUES ('a0000000-0000-4000-8000-0000000000bb','claimed','milano', now() - interval '40 days')$q$));
SELECT qa.check('…the row carries the time the database saw', 'true',
  (SELECT (created_at > now() - interval '1 minute')::text FROM public.quiz_funnel_events WHERE funnel_key = 'a0000000-0000-4000-8000-0000000000bb'));

-- fabricated login failures lock out only the address they come from
CREATE FUNCTION qa.login_locked(p_email text, p_headers text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE res text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  PERFORM set_config('request.headers', p_headers, true);
  SET LOCAL ROLE anon;
  SELECT (public.check_login_rate_limit(p_email) ->> 'locked') INTO res;
  RESET ROLE;
  PERFORM set_config('request.headers', '', true);
  RETURN res;
END $$;

SELECT qa.check('login lock: five fabricated failures from the attacker are accepted', 'ok rows=1',
  qa.as_user('anon', NULL, $q$SELECT public.record_login_attempt('victim@example.com', false)$q$, '{"x-real-ip":"198.51.100.7"}'));
SELECT qa.as_user('anon', NULL, $q$SELECT public.record_login_attempt('victim@example.com', false)$q$, '{"x-real-ip":"198.51.100.7"}') FROM generate_series(1, 4);
SELECT qa.check('login lock: …and lock the ATTACKER''s address out', 'true', qa.login_locked('victim@example.com', '{"x-real-ip":"198.51.100.7"}'));
SELECT qa.check('login lock: …but not the victim, who signs in from another address', 'false', qa.login_locked('victim@example.com', '{"x-real-ip":"203.0.113.9"}'));
SELECT qa.check('login lock: …and a caller sees nothing of the attempts of others (no activity oracle)', 'false', qa.login_locked('victim@example.com', '{"cf-connecting-ip":"192.0.2.44"}'));
SELECT qa.check('login lock: only a hash of the address is stored', 'true',
  (SELECT (count(*) > 0 AND bool_and(caller ~ '^[0-9a-f]{16}$'))::text FROM public.login_attempts WHERE email = 'victim@example.com' AND caller <> ''));
SELECT qa.check('login lock: anon cannot read or write the attempts table directly', 'ok rows=0', qa.as_user('anon', NULL, $q$SELECT * FROM public.login_attempts$q$));
SELECT qa.check('login lock: the helper that derives the caller is not callable by anon', 'false', (SELECT has_function_privilege('anon', 'public.login_attempt_caller()', 'EXECUTE')::text));

-- 13. what the live database taught us (2026-12-23): no stray policy, and every column the app reads ----------------------
SELECT qa.check('anon cannot rewrite a product', 'ok rows=0', qa.as_user('anon', NULL, $q$UPDATE public.custom_products SET description = 'defaced'$q$));
SELECT qa.check('anon cannot rewrite a quiz card', 'ok rows=0', qa.as_user('anon', NULL, $q$UPDATE public.quiz_cards SET text_it = 'defaced'$q$));
SELECT qa.check('anon cannot hide a product everywhere', 'ERROR 42501', qa.as_user('anon', NULL, $q$INSERT INTO public.product_global_status(product_id, hidden) VALUES ('evil', true)$q$));
SELECT qa.check('a role-less account cannot touch store settings', 'ERROR 42501', qa.as_user('authenticated', :X::uuid, $q$INSERT INTO public.product_settings(product_id, store_id, active) VALUES ('evil', 'milano', false)$q$));
SELECT qa.check('a role-less account reads no funnel event', 'ok rows=0', qa.as_user('authenticated', :X::uuid, $q$SELECT * FROM public.quiz_funnel_events$q$));
SELECT qa.check('a funnel event of an unknown type is refused', 'ERROR 23514', qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_funnel_events(funnel_key,event_type,store_id) VALUES ('a0000000-0000-4000-8000-0000000000cc','bought','milano')$q$));
SELECT qa.check('the kiosk''s start-up query on the store settings works on a database built from the migrations', 'ok rows=',
  qa.as_user('anon', NULL, $q$SELECT product_id, active, price_override, image_url, video_url, discount_percent FROM public.product_settings WHERE store_id = 'milano'$q$));

-- 14. one lead, one e-mail, one code (20261224000001) --------------------------------------------------------------------
-- (the flood tests above filled the 120-per-minute window: let it pass)
UPDATE public.quiz_sessions SET created_at = created_at - interval '5 minutes' WHERE created_at > now() - interval '2 minutes';
SELECT qa.check('anon: a backdated lead (invisible to every hourly limit) is refused', 'ERROR 42501',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at,created_at) VALUES ('victim@example.com','p1',70,'milano',now(),now()-interval '2 days')$q$));
SELECT qa.check('anon: a lead dated in the future is refused', 'ERROR 42501',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at,created_at) VALUES ('victim@example.com','p1',70,'milano',now(),now()+interval '1 day')$q$));
SELECT qa.check('anon: a lead whose e-mail is already "reserved" is refused', 'ERROR 42501',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at,email_reserved_at) VALUES ('victim@example.com','p1',70,'milano',now(),now())$q$));
SELECT qa.check('anon cannot reserve an e-mail', 'ERROR 42501', qa.as_user('anon', NULL, $q$SELECT public.begin_session_email('aaaaaaaa-0000-4000-8000-000000000001','x',5)$q$));
SELECT qa.check('a signed-in manager cannot reserve one either', 'ERROR 42501', qa.as_user('authenticated', :M::uuid, $q$SELECT public.begin_session_email('aaaaaaaa-0000-4000-8000-000000000001','x',5)$q$));

INSERT INTO public.quiz_sessions(id,email,matched_product_id,match_percent,store_id,created_at) VALUES
 ('eeeeeeee-0000-4000-8000-000000000001','Mail.Once@example.com','p1',80,'milano',now()),
 ('eeeeeeee-0000-4000-8000-000000000002','mail.once@EXAMPLE.com','p1',80,'lisboa',now()),
 ('eeeeeeee-0000-4000-8000-000000000003','late@example.com','p1',80,'milano',now()-interval '25 hours');
CREATE FUNCTION qa.reserve(p_n int, p_code text, p_skip boolean DEFAULT false) RETURNS text LANGUAGE sql AS $$
  SELECT (r ->> 'send') || ' ' || (r ->> 'reason') || ' ' || coalesce(r ->> 'code', '-')
    FROM public.begin_session_email(('eeeeeeee-0000-4000-8000-00000000000' || p_n)::uuid, p_code, 10, p_skip) r;
$$;
SELECT qa.check('e-mail: the first delivery may send', 'true reserved SUP-0000000110', qa.reserve(1, 'SUP-0000000110'));
SELECT qa.check('e-mail: a second delivery of the same event may not', 'false in_progress SUP-0000000110', qa.reserve(1, 'SUP-0000000210'));
SELECT qa.check('e-mail: nor a second lead of the same person meanwhile, whatever the case; its code is stored', 'false rate_limited SUP-0000000310', qa.reserve(2, 'SUP-0000000310'));
UPDATE public.quiz_sessions SET email_reserved_at = NULL WHERE id = 'eeeeeeee-0000-4000-8000-000000000001';
SELECT qa.check('e-mail: after a refusal of the provider it may be tried again, with the SAME code', 'true reserved SUP-0000000110', qa.reserve(1, 'SUP-0000000410'));
UPDATE public.quiz_sessions SET email_reserved_at = now() - interval '6 minutes' WHERE id = 'eeeeeeee-0000-4000-8000-000000000001';
SELECT qa.check('e-mail: a reservation left by a crash expires, and the code is still the same', 'true reserved SUP-0000000110', qa.reserve(1, 'SUP-0000000510'));
UPDATE public.quiz_sessions SET email_sent = true WHERE id = 'eeeeeeee-0000-4000-8000-000000000001';
SELECT qa.check('e-mail: once sent, never again', 'false already_sent SUP-0000000110', qa.reserve(1, 'SUP-0000000610'));
SELECT qa.check('e-mail: one per address per hour', 'false rate_limited SUP-0000000310', qa.reserve(2, 'SUP-0000000710'));
SELECT qa.check('e-mail: a staff test address skips the limit', 'true reserved SUP-0000000310', qa.reserve(2, 'SUP-0000000710', true));
SELECT qa.check('e-mail: not for a lead whose 24-hour code would have expired', 'false expired -', qa.reserve(3, 'SUP-0000000810'));
SELECT qa.check('e-mail: a lead deleted meanwhile gets none', 'false unknown_session -', qa.reserve(9, 'SUP-0000000910'));
DELETE FROM public.quiz_sessions WHERE id::text LIKE 'eeeeeeee-%';

-- 15. staff send again an e-mail that failed (20261225000001) ------------------------------------------------------------
INSERT INTO public.quiz_sessions(id,email,matched_product_id,match_percent,store_id,created_at,email_sent,email_reserved_at,discount_code) VALUES
 ('ffffffff-0000-4000-8000-000000000001','again@example.com','p1',80,'milano',now()-interval '2 hours',false,NULL,'SUP-0000000A10'),
 ('ffffffff-0000-4000-8000-000000000002','other@example.com','p1',80,'lisboa',now()-interval '2 hours',false,NULL,NULL),
 ('ffffffff-0000-4000-8000-000000000003','done@example.com','p1',80,'milano',now()-interval '3 hours',true,now()-interval '3 hours','SUP-0000000B10'),
 ('ffffffff-0000-4000-8000-000000000004','busy@example.com','p1',80,'milano',now()-interval '2 hours',false,now()-interval '1 minute','SUP-0000000C10'),
 ('ffffffff-0000-4000-8000-000000000005','stale@example.com','p1',80,'milano',now()-interval '25 hours',false,NULL,NULL),
 ('ffffffff-0000-4000-8000-000000000006','twice@example.com','p1',80,'milano',now()-interval '20 minutes',true,now()-interval '20 minutes','SUP-0000000D10'),
 ('ffffffff-0000-4000-8000-000000000007','Twice@example.com','p1',80,'milano',now()-interval '10 minutes',false,NULL,'SUP-0000000E10');
CREATE FUNCTION qa.resend(p_uid uuid, p_n int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r text;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.resend_session_email(('ffffffff-0000-4000-8000-00000000000' || p_n)::uuid);
  RESET ROLE;
  RETURN r;
END $$;
SELECT qa.check('resend: without a webhook it says so instead of pretending', 'not_configured', qa.resend(:M::uuid, 1));
CREATE TRIGGER "on-session-created" AFTER INSERT ON public.quiz_sessions FOR EACH ROW
  EXECUTE FUNCTION supabase_functions.http_request('https://ref.supabase.co/functions/v1/on-session-created', 'POST', '{"Content-type":"application/json","x-webhook-secret":"s3cr\\et \"q\""}', '{}', '5000');
SELECT qa.check('resend: anon is refused', 'ERROR 42501', qa.as_user('anon', NULL, $q$SELECT public.resend_session_email('ffffffff-0000-4000-8000-000000000001')$q$));
SELECT qa.check('resend: a role-less account is refused', 'ERROR 42501', qa.as_user('authenticated', :X::uuid, $q$SELECT public.resend_session_email('ffffffff-0000-4000-8000-000000000001')$q$));
SELECT qa.check('resend: a consulente is refused', 'ERROR 42501', qa.as_user('authenticated', :C::uuid, $q$SELECT public.resend_session_email('ffffffff-0000-4000-8000-000000000001')$q$));
SELECT qa.check('resend: a store responsible does not even learn that another store''s lead exists', 'unknown_session', qa.resend(:R::uuid, 2));
SELECT qa.check('resend: nor a manager one that is not there', 'unknown_session', qa.resend(:M::uuid, 9));
SELECT qa.check('resend: an e-mail already sent', 'already_sent', qa.resend(:M::uuid, 3));
SELECT qa.check('resend: one being sent right now', 'in_progress', qa.resend(:M::uuid, 4));
SELECT qa.check('resend: a lead older than 24 hours', 'expired', qa.resend(:M::uuid, 5));
SELECT qa.check('resend: a customer who got an e-mail in the last hour', 'rate_limited', qa.resend(:M::uuid, 7));
SELECT qa.check('resend: none of these called the e-mail function', '0', (SELECT count(*)::text FROM net.posted));
SELECT qa.check('resend: a store responsible, for their own store', 'queued', qa.resend(:R::uuid, 1));
SELECT qa.check('resend: a manager, for any store', 'queued', qa.resend(:M::uuid, 2));
SELECT qa.check('resend: it repeats the webhook''s call — address, secret, the lead as an INSERT',
  'https://ref.supabase.co/functions/v1/on-session-created|s3cr/et "q"|INSERT|ffffffff-0000-4000-8000-000000000001|again@example.com',
  (SELECT concat_ws('|', url, translate(headers ->> 'x-webhook-secret', '\', '/'), body ->> 'type', body -> 'record' ->> 'id', body -> 'record' ->> 'email') FROM net.posted ORDER BY id LIMIT 1));
SELECT qa.check('resend: a disabled webhook is not repeated', 'ok', qa.as_user('postgres', NULL, $q$ALTER TABLE public.quiz_sessions DISABLE TRIGGER "on-session-created"$q$));
SELECT qa.check('resend: …it counts as not configured', 'not_configured', qa.resend(:M::uuid, 1));
SELECT qa.check('resend: staff cannot read the queue (it carries the secret)', 'ERROR 42501', qa.as_user('authenticated', :M::uuid, $q$SELECT * FROM net.posted$q$));
DROP TRIGGER "on-session-created" ON public.quiz_sessions;
DELETE FROM public.quiz_sessions WHERE id::text LIKE 'ffffffff-%';

-- 13. the review of 27 December 2026 ---------------------------------------------------------------------------------
-- a flood of leads is answered "later" (53400 → HTTP 503: the kiosk keeps the lead and delivers it), the limit per address is a refusal
SELECT qa.check('flood: the 121st lead of a minute is answered with 53400, from any store', 'ERROR 53400',
  qa.as_user('postgres', NULL, $q$DO $d$ BEGIN
    INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at) SELECT 'flood'||g||'@example.com','p1',70,'milano',now() FROM generate_series(1,121) g; END $d$$q$));
SELECT qa.check('flood: the sixth lead of one address in an hour is a refusal', 'ERROR P0001',
  qa.as_user('postgres', NULL, $q$INSERT INTO public.quiz_sessions(email,matched_product_id,match_percent,store_id,consent_given_at) SELECT 'six@example.com','p1',70,'milano',now() FROM generate_series(1,6)$q$));
SELECT qa.check('funnel: the 301st event of a kind in a minute is refused', 'ERROR 53400',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_funnel_events(funnel_key,event_type,store_id) SELECT gen_random_uuid()::text,'claimed','milano' FROM generate_series(1,301)$q$));
SELECT qa.check('funnel: a busy but real minute is accepted', 'ok rows=100',
  qa.as_user('anon', NULL, $q$INSERT INTO public.quiz_funnel_events(funnel_key,event_type,store_id) SELECT gen_random_uuid()::text,'quiz_started','milano' FROM generate_series(1,100)$q$));

SELECT qa.check('audit log: a store responsible writes for their own store', 'ok rows=1',
  qa.as_user('authenticated', :R::uuid, $q$INSERT INTO public.manager_audit_log(user_id,user_email,product_id,action,store_id,created_at) VALUES ('22222222-2222-4222-8222-222222222222','manager@example.com','stamp','product_toggle','milano',now()-interval '40 days')$q$));
SELECT qa.check('audit log: …the database signs and dates it, whatever the browser claimed', 'resp@example.com|t',
  (SELECT user_email||'|'||left((created_at > now()-interval '1 minute')::text,1) FROM public.manager_audit_log WHERE product_id='stamp'));
SELECT qa.check('audit log: not for another store', 'ERROR 42501',
  qa.as_user('authenticated', :R::uuid, $q$INSERT INTO public.manager_audit_log(user_id,product_id,action,store_id) VALUES ('22222222-2222-4222-8222-222222222222','p1','x','lisboa')$q$));
SELECT qa.check('audit log: a consulente changes nothing, so writes nothing', 'ERROR 42501',
  qa.as_user('authenticated', :C::uuid, $q$INSERT INTO public.manager_audit_log(user_id,product_id,action,store_id) VALUES ('33333333-3333-4333-8333-333333333333','p1','x','milano')$q$));

UPDATE public.quiz_sessions SET code_redeemed = true WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003';
SELECT qa.check('codes: a used code cannot be made valid again', 'ERROR 42501',
  qa.as_user('authenticated', :R::uuid, $q$UPDATE public.quiz_sessions SET code_redeemed = false, code_redeemed_at = NULL WHERE id = 'aaaaaaaa-0000-4000-8000-000000000003'$q$));
SELECT qa.check('codes: a consulente cannot mark one as used', 'ERROR', qa.as_user('authenticated', :C::uuid, $q$SELECT public.mark_code_redeemed('aaaaaaaa-0000-4000-8000-000000000001')$q$));

INSERT INTO public.quiz_sessions(id,email,matched_product_id,match_percent,store_id,created_at,email_sent,discount_code,email_reserved_at) VALUES
  ('eeeeeeee-0000-4000-8000-000000000001','cool58@example.com','p1',80,'milano',now()-interval '58 minutes',true,'SUP-CCCCCCC005',now()-interval '58 minutes'),
  ('eeeeeeee-0000-4000-8000-000000000002','coolresent@example.com','p1',80,'milano',now()-interval '65 minutes',true,'SUP-CCCCCCC105',now()-interval '20 minutes'),
  ('eeeeeeee-0000-4000-8000-000000000003','coolfree@example.com','p1',80,'milano',now()-interval '65 minutes',true,'SUP-CCCCCCC205',now()-interval '65 minutes');
SELECT qa.check('cooldown: two minutes before the hour it still says so', 'true|0.1', (SELECT in_cooldown||'|'||hours_remaining FROM public.check_email_cooldown('cool58@example.com')));
SELECT qa.check('cooldown: an e-mail resent 20 minutes ago counts', 'true|0.7', (SELECT in_cooldown||'|'||hours_remaining FROM public.check_email_cooldown('COOLresent@example.com')));
SELECT qa.check('cooldown: after an hour the visitor may play again', 'false|0', (SELECT in_cooldown||'|'||hours_remaining FROM public.check_email_cooldown('coolfree@example.com')));
DELETE FROM public.quiz_sessions WHERE id::text LIKE 'eeeeeeee-%';

SELECT qa.check('roles: the last manager cannot demote themselves', 'ERROR 42501: this is the last manager',
  qa.as_user('authenticated', :M::uuid, $q$SELECT public.upsert_store_role_admin('manager@example.com','consulente')$q$));
SELECT qa.check('roles: with a second manager they may', 'ok rows=1',
  qa.as_user('authenticated', :M::uuid, $q$SELECT public.upsert_store_role_admin('nobody@example.com','manager')$q$));
SELECT qa.check('roles: …', 'ok rows=1', qa.as_user('authenticated', :M::uuid, $q$SELECT public.upsert_store_role_admin('manager@example.com','consulente')$q$));
UPDATE public.store_roles SET role='manager', store_id=NULL WHERE user_id='11111111-1111-4111-8111-111111111111';
DELETE FROM public.store_roles WHERE user_id='44444444-4444-4444-8444-444444444444';

INSERT INTO public.custom_products(id,name,description,price,tags,faq,status) VALUES ('gone','x','x','€1',ARRAY['audio'],'[]','archived');
INSERT INTO public.product_settings(product_id,store_id,active,price_override) VALUES ('gone','milano',false,'€9'), ('gone','lisboa',true,NULL);
INSERT INTO public.product_global_status(product_id,hidden) VALUES ('gone',true);
SELECT qa.check('catalogue: a store responsible sees what is hidden in all stores', 'ok rows=1', qa.as_user('authenticated', :R::uuid, $q$SELECT * FROM public.product_global_status WHERE product_id='gone'$q$));
SELECT qa.check('catalogue: …but cannot change it', 'ok rows=0', qa.as_user('authenticated', :R::uuid, $q$UPDATE public.product_global_status SET hidden=false WHERE product_id='gone'$q$));
SELECT qa.check('catalogue: deleting a product…', 'ok rows=1', qa.as_user('authenticated', :M::uuid, $q$DELETE FROM public.custom_products WHERE id='gone'$q$));
SELECT qa.check('catalogue: …takes its settings with it, in every store', '0', (SELECT ((SELECT count(*) FROM public.product_settings WHERE product_id='gone') + (SELECT count(*) FROM public.product_global_status WHERE product_id='gone'))::text));

-- report ---------------------------------------------------------------------------------------------------------
\o
\pset format aligned
SELECT CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END AS res, name, expected, left(actual, 100) AS actual FROM qa.results WHERE NOT ok OR :'verbose' = 'on' ORDER BY n;
SELECT count(*) FILTER (WHERE ok) AS passed, count(*) FILTER (WHERE NOT ok) AS failed FROM qa.results;
