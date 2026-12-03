#!/usr/bin/env bash
set -euo pipefail

DB_CONTAINER="${1:-}"
if [[ -z "$DB_CONTAINER" ]]; then
  echo "Usage: $0 <supabase-db-container>" >&2
  exit 2
fi

for isolation in "READ COMMITTED" "REPEATABLE READ"; do
  if [[ "$isolation" == "READ COMMITTED" ]]; then
    suffix="1"
  else
    suffix="2"
  fi

  owner_a="40000000-0000-0000-0000-00000000000${suffix}"
  owner_b="40000000-0000-0000-0000-00000000001${suffix}"
  org_id="50000000-0000-0000-0000-00000000000${suffix}"
  email_a="owner-a-${suffix}@concurrency.example.test"
  email_b="owner-b-${suffix}@concurrency.example.test"
  log_a="$(mktemp)"
  log_b="$(mktemp)"

  cleanup() {
    docker exec "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
      -c "DELETE FROM public.organizations WHERE id = '$org_id';" >/dev/null
    docker exec "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
      -c "DELETE FROM auth.users WHERE id IN ('$owner_a', '$owner_b');" >/dev/null
    rm -f "$log_a" "$log_b"
  }

  docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES
  ('$owner_a', 'authenticated', 'authenticated', '$email_a', '', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('$owner_b', 'authenticated', 'authenticated', '$email_b', '', now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now());

INSERT INTO public.organizations (id, name, slug)
VALUES ('$org_id', 'Owner Concurrency $suffix', 'owner-concurrency-$suffix');

INSERT INTO public.organization_members (org_id, user_id, role)
VALUES
  ('$org_id', '$owner_a', 'owner'),
  ('$org_id', '$owner_b', 'owner');
SQL

  run_demotion() {
    local user_id="$1"
    local logfile="$2"
    docker exec "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
      -c "BEGIN;
          SET TRANSACTION ISOLATION LEVEL $isolation;
          SET LOCAL ROLE authenticated;
          SELECT set_config('request.jwt.claim.sub', '$user_id', true);
          SELECT set_config('request.jwt.claims',
            '{\"sub\":\"$user_id\",\"role\":\"authenticated\",\"aud\":\"authenticated\"}', true);
          SELECT pg_sleep(0.4);
          UPDATE public.organization_members
             SET role = 'member'
           WHERE org_id = '$org_id' AND user_id = '$user_id';
          COMMIT;" >"$logfile" 2>&1
  }

  set +e
  run_demotion "$owner_a" "$log_a" &
  pid_a=$!
  run_demotion "$owner_b" "$log_b" &
  pid_b=$!
  wait "$pid_a"
  status_a=$?
  wait "$pid_b"
  status_b=$?
  set -e

  remaining="$(docker exec "$DB_CONTAINER" psql -U postgres -d postgres -At -v ON_ERROR_STOP=1 \
    -c "SELECT count(*) FROM public.organization_members WHERE org_id = '$org_id' AND role = 'owner';")"

  if [[ "$remaining" -lt 1 ]]; then
    cat "$log_a" "$log_b" >&2
    cleanup
    echo "FAIL: concurrent owner demotions removed every owner under $isolation" >&2
    exit 1
  fi

  if [[ "$status_a" -eq 0 && "$status_b" -eq 0 ]]; then
    cleanup
    echo "FAIL: both owner demotions committed under $isolation" >&2
    exit 1
  fi

  if ! grep -Eqi '23514|40001|An organization must retain at least one owner|could not serialize' "$log_a" "$log_b"; then
    cat "$log_a" "$log_b" >&2
    cleanup
    echo "FAIL: a concurrent demotion failed for an unexpected reason under $isolation" >&2
    exit 1
  fi

  cleanup
  echo "PASS: owner invariant preserved under $isolation (remaining owners: $remaining)"
done
# Two independent PostgreSQL sessions must never both claim the same Stripe event.
event_id="evt-concurrent-stripe-claim-0001"
stripe_log_a="$(mktemp)"
stripe_log_b="$(mktemp)"

cleanup_stripe_event() {
  docker exec "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "DELETE FROM public.stripe_webhook_events WHERE event_id = '$event_id';" >/dev/null
  rm -f "$stripe_log_a" "$stripe_log_b"
}

run_first_stripe_delivery() {
  docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -q -A -t -v ON_ERROR_STOP=1 <<SQL
BEGIN;
SELECT public.claim_stripe_webhook_event('$event_id', 'invoice.payment_succeeded', '11111111-1111-4111-8111-111111111111');
SELECT pg_sleep(1);
SELECT public.complete_stripe_webhook_event('$event_id', '11111111-1111-4111-8111-111111111111');
COMMIT;
SQL
}

set +e
run_first_stripe_delivery >"$stripe_log_a" 2>&1 &
stripe_pid_a=$!
sleep 0.2
docker exec "$DB_CONTAINER" psql -U postgres -d postgres -A -t -v ON_ERROR_STOP=1 \
  -c "SELECT public.claim_stripe_webhook_event('$event_id', 'invoice.payment_succeeded', '22222222-2222-4222-8222-222222222222');" \
  >"$stripe_log_b" 2>&1
stripe_status_b=$?
wait "$stripe_pid_a"
stripe_status_a=$?
set -e

first_claim="$(awk 'NF { print; exit }' "$stripe_log_a")"
second_claim="$(awk 'NF { print; exit }' "$stripe_log_b")"

if [[ "$stripe_status_a" -ne 0 || "$stripe_status_b" -ne 0 || "$first_claim" != "claimed" || "$second_claim" != "processed" ]]; then
  cat "$stripe_log_a" "$stripe_log_b" >&2
  cleanup_stripe_event
  echo "FAIL: concurrent Stripe deliveries were not serialized" >&2
  exit 1
fi

cleanup_stripe_event
echo "PASS: concurrent Stripe deliveries produce one processing claim"

# Two independent requests for one organization/plan must converge on one
# durable Checkout Session. A retry after the winner finishes reuses its URL.
checkout_org_id="50000000-0000-0000-0000-000000000003"
checkout_owner_id="40000000-0000-0000-0000-000000000003"
checkout_email="checkout-concurrency-owner@example.test"
checkout_lease_a="33333333-3333-4333-8333-333333333331"
checkout_lease_b="33333333-3333-4333-8333-333333333332"
checkout_log_a="$(mktemp)"
checkout_log_b="$(mktemp)"
checkout_url="https://checkout.stripe.com/c/pay/cs_test_concurrent_checkout_001"

cleanup_checkout() {
  docker exec "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "DELETE FROM public.organizations WHERE id = '$checkout_org_id';" >/dev/null
  docker exec "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "DELETE FROM auth.users WHERE id = '$checkout_owner_id';" >/dev/null
  rm -f "$checkout_log_a" "$checkout_log_b"
}

docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES (
  '$checkout_owner_id', 'authenticated', 'authenticated', '$checkout_email', '', now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now()
);
INSERT INTO public.organizations (id, name, slug)
VALUES ('$checkout_org_id', 'Checkout Concurrency', 'checkout-concurrency-p0');
INSERT INTO public.organization_members (org_id, user_id, role)
VALUES ('$checkout_org_id', '$checkout_owner_id', 'owner');
SQL

run_first_checkout() {
  docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -q -A -t -v ON_ERROR_STOP=1 <<SQL
SELECT public.claim_checkout_attempt(
  '$checkout_org_id', 'starter', 'price_checkout_concurrency_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', '$checkout_lease_a'
) ->> 'status';
SELECT pg_sleep(1);
SELECT public.complete_checkout_attempt(
  (SELECT id FROM public.checkout_attempts WHERE org_id = '$checkout_org_id' AND status = 'creating'),
  '$checkout_lease_a',
  'cs_test_concurrent_checkout_001',
  '$checkout_url',
  now() + interval '12 hours'
);
SQL
}

set +e
run_first_checkout >"$checkout_log_a" 2>&1 &
checkout_pid_a=$!
sleep 0.2
docker exec "$DB_CONTAINER" psql -U postgres -d postgres -q -A -t -v ON_ERROR_STOP=1 \
  -c "SELECT public.claim_checkout_attempt(
    '$checkout_org_id', 'starter', 'price_checkout_concurrency_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', '$checkout_lease_b'
  ) ->> 'status';" >"$checkout_log_b" 2>&1
checkout_status_b=$?
wait "$checkout_pid_a"
checkout_status_a=$?
set -e

first_checkout_status="$(awk 'NF { print; exit }' "$checkout_log_a")"
second_checkout_status="$(awk 'NF { print; exit }' "$checkout_log_b")"

if [[ "$checkout_status_a" -ne 0 || "$checkout_status_b" -ne 0 \
   || "$first_checkout_status" != "claimed" || "$second_checkout_status" != "in_progress" ]]; then
  cat "$checkout_log_a" "$checkout_log_b" >&2
  cleanup_checkout
  echo "FAIL: concurrent checkout requests were not serialized per organization" >&2
  exit 1
fi

retry_result="$(docker exec "$DB_CONTAINER" psql -U postgres -d postgres -q -A -t -v ON_ERROR_STOP=1 \
  -c "SELECT jsonb_build_array(
    public.claim_checkout_attempt(
      '$checkout_org_id', 'starter', 'price_checkout_concurrency_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', gen_random_uuid()
    ) ->> 'status',
    public.claim_checkout_attempt(
      '$checkout_org_id', 'starter', 'price_checkout_concurrency_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', gen_random_uuid()
    ) ->> 'checkout_url'
  );")"

if [[ "$retry_result" != *'"ready"'* || "$retry_result" != *"$checkout_url"* ]]; then
  echo "FAIL: retry did not reuse the existing Checkout URL: $retry_result" >&2
  cleanup_checkout
  exit 1
fi

active_attempts="$(docker exec "$DB_CONTAINER" psql -U postgres -d postgres -q -A -t -v ON_ERROR_STOP=1 \
  -c "SELECT count(*) FROM public.checkout_attempts WHERE org_id = '$checkout_org_id' AND status IN ('creating', 'ready');")"
if [[ "$active_attempts" != "1" ]]; then
  echo "FAIL: expected exactly one active checkout attempt, found $active_attempts" >&2
  cleanup_checkout
  exit 1
fi

cleanup_checkout
echo "PASS: concurrent checkout requests serialize and retry reuses one Stripe Session"

# A shared per-key rate-limit row must serialize simultaneous consumers.
rate_org_id="50000000-0000-0000-0000-000000000004"
rate_user_id="40000000-0000-0000-0000-000000000004"
rate_key_id="60000000-0000-0000-0000-000000000001"
rate_log_a="$(mktemp)"
rate_log_b="$(mktemp)"

cleanup_rate_limit() {
  docker exec "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "DELETE FROM public.organizations WHERE id = '$rate_org_id';" >/dev/null
  docker exec "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "DELETE FROM auth.users WHERE id = '$rate_user_id';" >/dev/null
  rm -f "$rate_log_a" "$rate_log_b"
}

docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES (
  '$rate_user_id', 'authenticated', 'authenticated', 'rate-limit-owner@example.test', '', now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now()
);
INSERT INTO public.organizations (id, name, slug)
VALUES ('$rate_org_id', 'Rate Limit Test', 'rate-limit-concurrency-p0');
INSERT INTO public.api_keys (id, org_id, user_id, name, key_hash, key_prefix)
VALUES (
  '$rate_key_id', '$rate_org_id', '$rate_user_id',
  'Concurrent rate limit test', repeat('b', 64), 'sk_test_rate...'
);
SQL

run_rate_limit_consumer() {
  docker exec "$DB_CONTAINER" psql -U postgres -d postgres -q -A -t -v ON_ERROR_STOP=1 \
    -c "WITH outcome AS (
      SELECT public.consume_api_key_rate_limit('$rate_key_id', 1, 60) AS result
    )
    SELECT (result ->> 'allowed') || '|' || (result ->> 'remaining') FROM outcome;"
}

set +e
run_rate_limit_consumer >"$rate_log_a" 2>&1 &
rate_pid_a=$!
run_rate_limit_consumer >"$rate_log_b" 2>&1 &
rate_pid_b=$!
wait "$rate_pid_a"
rate_status_a=$?
wait "$rate_pid_b"
rate_status_b=$?
set -e

rate_result_a="$(awk 'NF { print; exit }' "$rate_log_a")"
rate_result_b="$(awk 'NF { print; exit }' "$rate_log_b")"
allowed_count=0
blocked_count=0
for rate_result in "$rate_result_a" "$rate_result_b"; do
  case "$rate_result" in
    true\|0) allowed_count=$((allowed_count + 1)) ;;
    false\|0) blocked_count=$((blocked_count + 1)) ;;
    *)
      cat "$rate_log_a" "$rate_log_b" >&2
      cleanup_rate_limit
      echo "FAIL: unexpected concurrent rate-limit response: $rate_result" >&2
      exit 1
      ;;
  esac
done

if [[ "$rate_status_a" -ne 0 || "$rate_status_b" -ne 0 \
   || "$allowed_count" -ne 1 || "$blocked_count" -ne 1 ]]; then
  cat "$rate_log_a" "$rate_log_b" >&2
  cleanup_rate_limit
  echo "FAIL: concurrent rate-limit consumers exceeded the shared window limit" >&2
  exit 1
fi

cleanup_rate_limit
echo "PASS: concurrent API key requests share one atomic rate-limit window"
