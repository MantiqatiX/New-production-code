#!/usr/bin/env bash
set -euo pipefail

: "\${DATABASE_URL:?DATABASE_URL is required for the disposable PostgreSQL test}"

user_id="f1000000-0000-4000-8000-000000000001"
log_dir="$(mktemp -d)"
log_a="\${log_dir}/request-a.log"
log_b="\${log_dir}/request-b.log"

cleanup() {
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 >/dev/null 2>&1 <<'SQL' || true
DROP TRIGGER IF EXISTS p1_test_delay_workspace_insert ON public.organizations;
DROP FUNCTION IF EXISTS public.p1_test_delay_workspace_insert();
DELETE FROM public.organizations
 WHERE name IN ('P1 Concurrent Bootstrap A', 'P1 Concurrent Bootstrap B');
DELETE FROM auth.users
 WHERE id = 'f1000000-0000-4000-8000-000000000001';
SQL
  rm -rf "$log_dir"
}
trap cleanup EXIT

# A test-only delay widens the race window after the function's membership
# pre-check. With the auth.users row lock, only one request may reach this
# trigger at a time; without it, both requests can create separate workspaces.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO auth.users (
  id, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES (
  'f1000000-0000-4000-8000-000000000001',
  'p1-concurrent-bootstrap@example.test',
  'test-only',
  now(),
  '{"provider":"email"}',
  '{}',
  now(),
  now()
)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.p1_test_delay_workspace_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $p1$
BEGIN
  IF coalesce(pg_catalog.current_setting('p1.test.concurrent_bootstrap', true), '') = 'on' THEN
    PERFORM pg_catalog.pg_sleep(0.75);
  END IF;
  RETURN NEW;
END;
$p1$;

DROP TRIGGER IF EXISTS p1_test_delay_workspace_insert ON public.organizations;
CREATE TRIGGER p1_test_delay_workspace_insert
  BEFORE INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.p1_test_delay_workspace_insert();
SQL

sql_a="
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '$user_id', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('p1.test.concurrent_bootstrap', 'on', true);
SELECT public.create_organization_with_owner('P1 Concurrent Bootstrap A');
COMMIT;
"
sql_b="
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '$user_id', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('p1.test.concurrent_bootstrap', 'on', true);
SELECT public.create_organization_with_owner('P1 Concurrent Bootstrap B');
COMMIT;
"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "$sql_a" >"$log_a" 2>&1 &
pid_a=$!
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "$sql_b" >"$log_b" 2>&1 &
pid_b=$!

status_a=0
status_b=0
wait "$pid_a" || status_a=$?
wait "$pid_b" || status_b=$?

if [[ "$status_a" -eq 0 && "$status_b" -eq 0 ]]; then
  cat "$log_a" "$log_b"
  echo "Both concurrent workspace requests succeeded; the user was assigned to multiple organizations." >&2
  exit 1
fi

if [[ "$status_a" -ne 0 && "$status_b" -ne 0 ]]; then
  cat "$log_a" "$log_b"
  echo "Neither concurrent workspace request succeeded." >&2
  exit 1
fi

loser_log="$log_a"
[[ "$status_a" -eq 0 ]] && loser_log="$log_b"
if ! grep -Fq "User already belongs to an organization" "$loser_log"; then
  cat "$log_a" "$log_b"
  echo "The losing request failed for an unexpected reason." >&2
  exit 1
fi

workspace_count="$(psql "$DATABASE_URL" -At -v ON_ERROR_STOP=1 -c \
  "SELECT count(*) FROM public.organizations WHERE name IN ('P1 Concurrent Bootstrap A', 'P1 Concurrent Bootstrap B')")"
membership_count="$(psql "$DATABASE_URL" -At -v ON_ERROR_STOP=1 -c \
  "SELECT count(*) FROM public.organization_members WHERE user_id = '$user_id' AND role = 'owner'")"

[[ "$workspace_count" == "1" ]] || {
  echo "Expected one workspace, found $workspace_count." >&2
  exit 1
}
[[ "$membership_count" == "1" ]] || {
  echo "Expected one owner membership, found $membership_count." >&2
  exit 1
}

echo "PASS: concurrent workspace creation serialized; exactly one organization and owner membership were created."
