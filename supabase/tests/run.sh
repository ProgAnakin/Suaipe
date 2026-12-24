#!/usr/bin/env bash
# Applies every migration, from zero, to a throw-away database on a PostgreSQL server you point it
# at, then runs the security attack suite (security.sql) against it — and runs that suite a SECOND
# time on a fresh database with the second-factor switch ON (require_mfa), to prove that enforcing it
# breaks nothing a signed-in aal2 user does. mfa.sql checks aal1 against aal2, table by table.
#
#   PGHOST=localhost PGUSER=postgres PGPASSWORD=… supabase/tests/run.sh
#   VERBOSE=on supabase/tests/run.sh        # list every check, not only the failures
#
# It creates (and finally drops) databases called suaipe_sql_test_<pid>_1/2/3, and the cluster-wide API
# roles of supabase-shim.sql — use a DISPOSABLE server (a local container, a CI service), never a
# real Supabase project. Needs `psql`; exits non-zero when a migration fails to apply or a check fails.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MIGRATIONS="$HERE/../migrations"
export PGHOST="${PGHOST:-localhost}" PGPORT="${PGPORT:-5432}" PGUSER="${PGUSER:-postgres}"
DB1="suaipe_sql_test_$$_1"
DB2="suaipe_sql_test_$$_2"
DB3="suaipe_sql_test_$$_3"
q() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }

cleanup() {
  for db in "$DB1" "$DB2" "$DB3"; do psql -X -q -d postgres -c "DROP DATABASE IF EXISTS $db" >/dev/null 2>&1 || true; done
}
trap cleanup EXIT

# a fresh database with the shim and every migration applied, in filename order; with a second argument, the live
# database's drift (drift-production.sql) is applied between the migrations it had and the ones it had not
build_db() {
  local db="$1" drift="${2:-}" applied=0
  q -d postgres -c "CREATE DATABASE $db" >/dev/null
  q -d "$db" -f "$HERE/supabase-shim.sql" >/dev/null
  for f in $(ls "$MIGRATIONS"/*.sql | sort); do
    if [ -n "$drift" ] && [[ "$(basename "$f")" > "20261011" ]]; then
      q -d "$db" -f "$HERE/drift-production.sql" >/dev/null
      drift=""
    fi
    if ! q -d "$db" -f "$f" >/dev/null 2>"$HERE/.last-error"; then
      echo "✗ migration failed to apply on an empty database: $(basename "$f")" >&2
      sed -n '1,5p' "$HERE/.last-error" >&2
      rm -f "$HERE/.last-error"
      exit 1
    fi
    applied=$((applied + 1))
  done
  rm -f "$HERE/.last-error"
  APPLIED="$applied"
}

# a suite keeps going after an individual failure and records every outcome in qa.results
run_suite() {
  # A statement that fails at the psql level (a typo, a type mismatch) records NO result and would silently vanish
  # from the count: the suite carries on after it (ON_ERROR_STOP is off by design), so it is caught here instead.
  local out
  out="$(psql -X -q -d "$1" -v verbose="${VERBOSE:-off}" -f "$HERE/$2" 2>&1 | grep -v -E '^$|NOTICE|DETAIL|^drop cascades' || true)"
  printf '%s\n' "$out"
  if printf '%s\n' "$out" | grep -q -E '(^|:)[0-9]*:? *ERROR:'; then
    echo "✗ $2: a statement failed to run (see the ERROR above) — its check recorded nothing" >&2
    exit 1
  fi
}
failures() { psql -X -At -d "$1" -c 'SELECT count(*) FROM qa.results WHERE NOT ok'; }

# ── pass 1: the second-factor switch as shipped (OFF), then mfa.sql turns it on and off ───────────────
build_db "$DB1"
echo "✓ $APPLIED migrations applied from zero"
run_suite "$DB1" security.sql
run_suite "$DB1" mfa.sql
failed="$(failures "$DB1")"
if [ "$failed" != "0" ]; then
  echo "✗ $failed security check(s) failed" >&2
  exit 1
fi

# ── twelve deliveries of the same event, and twelve leads of one person, at the same instant ───────────
race() { # $1 = SQL expression for the lead of caller N; $2 = the instant they all fire
  q -d "$DB1" -c "DELETE FROM public.quiz_sessions WHERE email = 'race@example.com';
    INSERT INTO public.quiz_sessions(id, email, matched_product_id, match_percent, store_id)
    SELECT ('eeeeeeee-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, 'race@example.com', 'p1', 80, 'milano' FROM generate_series(1, 4) i"
  local pids=() out; out="$(mktemp -d)"
  for i in $(seq 1 12); do
    psql -X -At -d "$DB1" -c "SELECT pg_sleep_until('$2'); SELECT public.begin_session_email(('eeeeeeee-0000-4000-8000-' || lpad((${1//N/$i})::text, 12, '0'))::uuid, 'SUP-RACE' || lpad('$i', 4, '0') || '10', 10) ->> 'send'" >"$out/$i" 2>&1 &
    pids+=($!)
  done
  wait "${pids[@]}"
  cat "$out"/* | grep -c '^true$' || true
  rm -rf "$out"
}
soon() { psql -X -At -d "$DB1" -c "SELECT clock_timestamp() + interval '1.5 seconds'"; }
same="$(race '1' "$(soon)" | tail -1)"
person="$(race '1 + N % 4' "$(soon)" | tail -1)"
if [ "$same" != "1" ] || [ "$person" != "1" ]; then
  echo "✗ 12 simultaneous deliveries: $same (one lead) and $person (four leads, one address) were allowed to send, expected 1 and 1" >&2
  exit 1
fi
echo "✓ 12 simultaneous deliveries reserve exactly one e-mail"

# ── fifty PIN guesses at the same instant, half through each door: the limit is 20 for everybody together ──────────
q -d "$DB1" -c "DELETE FROM public.admin_access_log;
  INSERT INTO public.app_config(key, value) VALUES ('staff_pin_hash', extensions.crypt('4821', extensions.gen_salt('bf'))) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value"
at="$(psql -X -At -d "$DB1" -c "SELECT clock_timestamp() + interval '2 seconds'")"
pids=()
for i in $(seq 1 50); do
  if [ $((i % 2)) = 0 ]; then guess="public.verify_staff_pin('0000', 'c$i')"; else guess="public.record_staff_pin_attempt(false, 'c$i')"; fi
  psql -X -q -At -d "$DB1" -c "SELECT pg_sleep_until('$at')" -c "SELECT $guess" >/dev/null 2>&1 &
  pids+=($!)
done
wait "${pids[@]}"
guesses="$(psql -X -At -d "$DB1" -c "SELECT count(*) FROM public.admin_access_log")"
if [ "$guesses" != "20" ]; then
  echo "✗ 50 simultaneous PIN guesses: $guesses were evaluated, expected 20" >&2
  exit 1
fi
echo "✓ 50 simultaneous PIN guesses: 20 evaluated, the rest locked out"

# ── pass 2: the same attack suite, with the second factor ENFORCED, as an aal2 user ───────────────────
build_db "$DB2"
q -d "$DB2" -c "UPDATE public.app_config SET value = 'on' WHERE key = 'require_mfa'" >/dev/null
echo "… the attack suite again, with require_mfa = on"
run_suite "$DB2" security.sql
failed="$(failures "$DB2")"
if [ "$failed" != "0" ]; then
  echo "✗ $failed security check(s) failed with the second factor enforced" >&2
  exit 1
fi

# ── pass 3: a database that had drifted like the live one, repaired by the later migrations ───────────
build_db "$DB3" drift
echo "… the attack suite on a database that had drifted like the live one"
run_suite "$DB3" security.sql
failed="$(failures "$DB3")"
if [ "$failed" != "0" ]; then
  echo "✗ $failed security check(s) failed on the drifted database" >&2
  exit 1
fi
# and nothing is left that a clean database does not have
policies() { psql -X -At -d "$1" -c "SELECT tablename, policyname, cmd, permissive, roles, qual, with_check FROM pg_policies WHERE schemaname IN ('public', 'storage') AND tablename <> 'app_settings' ORDER BY 1, 2"; }
if ! diff <(policies "$DB1") <(policies "$DB3"); then
  echo "✗ the drifted database still has other policies than a clean one (< clean, > drifted)" >&2
  exit 1
fi
echo "✓ all security checks passed"
