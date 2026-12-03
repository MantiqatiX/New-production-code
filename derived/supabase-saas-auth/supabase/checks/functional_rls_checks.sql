-- Local integration checks for RLS and protected data paths.
-- This script seeds temporary Auth users and tenant rows inside one transaction,
-- switches to the authenticated role, asserts behavior, then rolls everything back.
-- Run only against a disposable local/test database.

BEGIN;

DO $seed$
DECLARE
  v_owner UUID := '10000000-0000-0000-0000-000000000001';
  v_member UUID := '10000000-0000-0000-0000-000000000002';
  v_other UUID := '20000000-0000-0000-0000-000000000003';
  v_new_user UUID := '10000000-0000-0000-0000-000000000004';
  v_invited_user UUID := '10000000-0000-0000-0000-000000000005';
  v_org UUID := '30000000-0000-0000-0000-000000000001';
  v_other_org UUID := '30000000-0000-0000-0000-000000000002';
BEGIN
  INSERT INTO auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  VALUES
    (v_owner, 'authenticated', 'authenticated', 'rls-owner@example.test', '', now(),
     '{"provider":"email","providers":["email"]}', '{"full_name":"RLS Owner"}', now(), now()),
    (v_member, 'authenticated', 'authenticated', 'rls-member@example.test', '', now(),
     '{"provider":"email","providers":["email"]}', '{"full_name":"RLS Member"}', now(), now()),
    (v_other, 'authenticated', 'authenticated', 'rls-other@example.test', '', now(),
     '{"provider":"email","providers":["email"]}', '{"full_name":"Other Tenant"}', now(), now()),
    (v_new_user, 'authenticated', 'authenticated', 'rls-onboarding@example.test', '', now(),
     '{"provider":"email","providers":["email"]}', '{"full_name":"Onboarding User"}', now(), now()),
    (v_invited_user, 'authenticated', 'authenticated', 'pending-invite@example.test', '', now(),
     '{"provider":"email","providers":["email"]}', '{"full_name":"Invited User"}', now(), now());

  INSERT INTO public.organizations (id, name, slug)
  VALUES
    (v_org, 'RLS Test Org', 'rls-test-org'),
    (v_other_org, 'Other Test Org', 'other-test-org');

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES
    (v_org, v_owner, 'owner'),
    (v_org, v_member, 'member'),
    (v_other_org, v_other, 'owner');

  INSERT INTO public.invitations (org_id, email, token, role, invited_by, expires_at)
  VALUES
    (v_org, 'pending-invite@example.test',
     'rls-functional-test-invitation-token-00000000000000000000000000000000',
     'member', v_owner, now() + interval '1 day');

  INSERT INTO public.invitations (org_id, email, token, role, invited_by, expires_at)
  VALUES
    (v_org, 'rls-owner@example.test',
     'rls-existing-member-invitation-token-00000000000000000000000000000000',
     'admin', v_owner, now() + interval '1 day'),
    (v_org, 'expired-invite@example.test',
     'rls-expired-invitation-token-00000000000000000000000000000000',
     'member', v_owner, now() - interval '1 day');

  INSERT INTO public.webhooks (org_id, url, secret, events)
  VALUES
    (v_org, 'https://example.test/webhook',
     'rls-functional-test-webhook-secret', ARRAY['member.joined']);

  INSERT INTO public.api_keys (id, org_id, user_id, name, key_hash, key_prefix)
  VALUES (
    '40000000-0000-0000-0000-000000000001',
    v_org,
    v_owner,
    'RLS API key usage test',
    repeat('a', 64),
    'sk_test_rls...'
  );

END;
$seed$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aud":"authenticated"}',
  true
);

DO $assertions$
DECLARE
  v_count INTEGER;
  v_rows INTEGER;
  v_created_org_id UUID;
  v_created_role TEXT;
  v_onboarding_completed BOOLEAN;
  v_forbidden BOOLEAN := FALSE;
BEGIN
  SELECT count(*) INTO v_count FROM public.organizations;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Tenant isolation failed: expected 1 visible organization, found %', v_count;
  END IF;

  SELECT count(*) INTO v_count
    FROM public.organization_members;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Tenant isolation failed: expected 2 visible memberships, found %', v_count;
  END IF;

  SELECT count(*) INTO v_count
    FROM public.profiles
   WHERE id = '10000000-0000-0000-0000-000000000002';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Same-organization profile read failed';
  END IF;

  SELECT count(*) INTO v_count
    FROM public.profiles
   WHERE id = '20000000-0000-0000-0000-000000000003';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Cross-tenant profile data is visible';
  END IF;

  UPDATE public.profiles
     SET full_name = 'RLS Owner Updated'
   WHERE id = auth.uid();
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'User could not update their own profile display name';
  END IF;

  BEGIN
    UPDATE public.profiles
       SET onboarding_completed = FALSE
     WHERE id = auth.uid();
    RAISE EXCEPTION 'Authenticated user unexpectedly changed onboarding state';
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_forbidden := TRUE;
  END;
  IF NOT v_forbidden THEN
    RAISE EXCEPTION 'Onboarding state write guard did not reject the update';
  END IF;

  v_forbidden := FALSE;
  BEGIN
    PERFORM token FROM public.invitations;
    RAISE EXCEPTION 'Authenticated user unexpectedly read invitation bearer tokens';
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_forbidden := TRUE;
  END;
  IF NOT v_forbidden THEN
    RAISE EXCEPTION 'Invitation token protection did not reject the read';
  END IF;

  v_forbidden := FALSE;
  BEGIN
    PERFORM secret FROM public.webhooks;
    RAISE EXCEPTION 'Authenticated user unexpectedly read webhook signing secrets';
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_forbidden := TRUE;
  END;
  IF NOT v_forbidden THEN
    RAISE EXCEPTION 'Webhook secret protection did not reject the read';
  END IF;

  v_forbidden := FALSE;
  BEGIN
    PERFORM key_hash FROM public.api_keys;
    RAISE EXCEPTION 'Authenticated user unexpectedly read API key digests';
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_forbidden := TRUE;
  END;
  IF NOT v_forbidden THEN
    RAISE EXCEPTION 'API key digest protection did not reject the read';
  END IF;

  v_forbidden := FALSE;
  BEGIN
    UPDATE public.api_keys
       SET last_used_at = now()
     WHERE id = '40000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'Authenticated user unexpectedly updated API key usage metadata';
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_forbidden := TRUE;
  END;
  IF NOT v_forbidden THEN
    RAISE EXCEPTION 'Authenticated API-key usage metadata write was not rejected';
  END IF;

  DECLARE
    v_invitation_result JSONB;
    v_invitation_pending BOOLEAN;
  BEGIN
    v_invitation_result := public.accept_invitation(
      'rls-existing-member-invitation-token-00000000000000000000000000000000'
    );
    IF v_invitation_result ->> 'error' <> 'already_member' THEN
      RAISE EXCEPTION 'Existing organization member should receive already_member, got %', v_invitation_result;
    END IF;

    SELECT accepted_at IS NULL
      INTO v_invitation_pending
      FROM public.invitations
     WHERE email = 'rls-owner@example.test'
       AND org_id = '30000000-0000-0000-0000-000000000001';

    IF v_invitation_pending IS DISTINCT FROM TRUE THEN
      RAISE EXCEPTION 'Duplicate acceptance consumed the pending invitation';
    END IF;

    v_invitation_result := public.accept_invitation(
      'rls-functional-test-invitation-token-00000000000000000000000000000000'
    );
    IF v_invitation_result ->> 'error' <> 'invitation_email_mismatch' THEN
      RAISE EXCEPTION 'An invitation addressed to another email must be rejected, got %', v_invitation_result;
    END IF;

    v_invitation_result := public.accept_invitation(
      'rls-expired-invitation-token-00000000000000000000000000000000'
    );
    IF v_invitation_result ->> 'error' <> 'invitation_expired' THEN
      RAISE EXCEPTION 'An expired invitation must be rejected, got %', v_invitation_result;
    END IF;
  END;

  UPDATE public.notifications
     SET read = TRUE
   WHERE user_id = auth.uid()
     AND read = FALSE;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows < 1 THEN
    RAISE EXCEPTION 'The notification read acknowledgement flow did not update a row';
  END IF;

  v_forbidden := FALSE;
  BEGIN
    UPDATE public.notifications
       SET title = 'User attempted to modify system content'
     WHERE user_id = auth.uid();
    RAISE EXCEPTION 'Authenticated user unexpectedly edited notification content';
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_forbidden := TRUE;
  END;
  IF NOT v_forbidden THEN
    RAISE EXCEPTION 'Notification content write guard did not reject the update';
  END IF;

  v_forbidden := FALSE;
  BEGIN
    UPDATE public.organization_members
       SET user_id = '20000000-0000-0000-0000-000000000003'
     WHERE org_id = '30000000-0000-0000-0000-000000000001'
       AND user_id = '10000000-0000-0000-0000-000000000002';
    RAISE EXCEPTION 'Organization owner unexpectedly changed membership identity';
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_forbidden := TRUE;
  END;
  IF NOT v_forbidden THEN
    RAISE EXCEPTION 'Membership identity guard did not reject the update';
  END IF;

  v_forbidden := FALSE;
  BEGIN
    DELETE FROM public.organization_members
     WHERE org_id = '30000000-0000-0000-0000-000000000001'
       AND user_id = auth.uid();
    RAISE EXCEPTION 'The last organization owner was unexpectedly removable';
  EXCEPTION
    WHEN check_violation THEN
      v_forbidden := TRUE;
  END;
  IF NOT v_forbidden THEN
    RAISE EXCEPTION 'Last-owner protection did not reject the deletion';
  END IF;

  -- Accept the valid invitation with the matching authenticated email.
  PERFORM set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000005', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated","aud":"authenticated"}',
    true
  );

  DECLARE
    v_invitation_result JSONB;
  BEGIN
    v_invitation_result := public.accept_invitation(
      'rls-functional-test-invitation-token-00000000000000000000000000000000'
    );
    IF v_invitation_result ->> 'org_id' <> '30000000-0000-0000-0000-000000000001' THEN
      RAISE EXCEPTION 'A valid invitation was not accepted, got %', v_invitation_result;
    END IF;

    SELECT count(*) INTO v_count
      FROM public.organization_members
     WHERE org_id = '30000000-0000-0000-0000-000000000001'
       AND user_id = auth.uid();
    IF v_count <> 1 THEN
      RAISE EXCEPTION 'Successful invitation acceptance did not create exactly one membership';
    END IF;

    SELECT onboarding_completed INTO v_onboarding_completed
      FROM public.profiles
     WHERE id = auth.uid();
    IF v_onboarding_completed IS DISTINCT FROM TRUE THEN
      RAISE EXCEPTION 'Invitation acceptance did not complete profile onboarding';
    END IF;

    v_invitation_result := public.accept_invitation(
      'rls-functional-test-invitation-token-00000000000000000000000000000000'
    );
    IF v_invitation_result ->> 'error' <> 'invitation_already_used' THEN
      RAISE EXCEPTION 'A previously accepted token must not be reusable, got %', v_invitation_result;
    END IF;
  END;

  -- Switch identity before checking the new user's profile. The profiles RLS
  -- policy correctly prevents the original owner from reading another user's row.
  PERFORM set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aud":"authenticated"}',
    true
  );

  -- A newly inserted auth.users row must create its companion profile.
  SELECT count(*) INTO v_count
    FROM public.profiles
   WHERE id = auth.uid();
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'The auth.users insert trigger did not create the new user profile';
  END IF;

  -- Exercise atomic first-workspace creation using the new user's identity.
  SELECT onboarding_completed INTO v_onboarding_completed
    FROM public.profiles
   WHERE id = auth.uid();
  IF v_onboarding_completed IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'A new profile should remain incomplete before workspace creation';
  END IF;

  SELECT public.create_organization('New User Workspace', 'new-user-workspace')
    INTO v_created_org_id;

  SELECT role INTO v_created_role
    FROM public.organization_members
   WHERE org_id = v_created_org_id
     AND user_id = auth.uid();
  IF v_created_role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Atomic workspace creation did not create the first owner membership';
  END IF;

  SELECT onboarding_completed INTO v_onboarding_completed
    FROM public.profiles
   WHERE id = auth.uid();
  IF v_onboarding_completed IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Workspace membership did not complete profile onboarding';
  END IF;

  -- A uniqueness failure after profile setup must roll back the organization
  -- and membership writes from the same create_organization RPC transaction.
  SELECT count(*) INTO v_count FROM public.organizations;
  SELECT count(*) INTO v_rows FROM public.organization_members;
  BEGIN
    PERFORM public.create_organization('Should Roll Back', 'rls-test-org');
    RAISE EXCEPTION 'Duplicate organization slug unexpectedly succeeded';
  EXCEPTION
    WHEN unique_violation THEN
      NULL;
  END;

  IF (SELECT count(*) FROM public.organizations) <> v_count
     OR (SELECT count(*) FROM public.organization_members) <> v_rows
     OR EXISTS (
       SELECT 1 FROM public.organizations
        WHERE slug = 'should-roll-back'
     ) THEN
    RAISE EXCEPTION 'Failed workspace creation left partial organization or membership data';
  END IF;

  -- Authorized owners may choose scopes at key creation; scope changes are forbidden afterward.
  INSERT INTO public.api_keys (
    org_id, user_id, name, key_hash, key_prefix, scopes
  )
  VALUES (
    v_created_org_id,
    auth.uid(),
    'Scoped API key regression',
    repeat('c', 64),
    'sk_test_scope...',
    ARRAY['identity:read', 'billing:read']::TEXT[]
  );

  SELECT count(*) INTO v_count
    FROM public.api_keys
   WHERE org_id = v_created_org_id
     AND user_id = auth.uid()
     AND scopes = ARRAY['identity:read', 'billing:read']::TEXT[];
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'API key scope selection was not persisted';
  END IF;

  v_forbidden := FALSE;
  BEGIN
    UPDATE public.api_keys
       SET scopes = ARRAY['api_keys:manage']::TEXT[]
     WHERE org_id = v_created_org_id
       AND user_id = auth.uid()
       AND name = 'Scoped API key regression';
    RAISE EXCEPTION 'Authenticated owner unexpectedly changed API key scopes';
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_forbidden := TRUE;
  END;
  IF NOT v_forbidden THEN
    RAISE EXCEPTION 'API key scope mutation was not rejected';
  END IF;
END;
$assertions$;

-- The Stripe event ledger is only callable by service_role and serializes
-- duplicate deliveries, failed retries, and abandoned processing leases.
RESET ROLE;
SET LOCAL ROLE service_role;

DO $api_key_usage_assertions$
DECLARE
  v_rows INTEGER;
BEGIN
  UPDATE public.api_keys
     SET last_used_at = now()
   WHERE id = '40000000-0000-0000-0000-000000000001'
     AND revoked_at IS NULL;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'service_role could not update last_used_at for a valid API key';
  END IF;
END;
$api_key_usage_assertions$;

DO $api_key_rate_limit_assertions$
DECLARE
  v_key_id UUID := '40000000-0000-0000-0000-000000000001';
  v_result JSONB;
BEGIN
  v_result := public.consume_api_key_rate_limit(v_key_id, 2, 60);
  IF v_result ->> 'allowed' IS DISTINCT FROM 'true'
     OR (v_result ->> 'remaining')::INTEGER <> 1 THEN
    RAISE EXCEPTION 'First API key request was not allowed with one remaining: %', v_result;
  END IF;

  v_result := public.consume_api_key_rate_limit(v_key_id, 2, 60);
  IF v_result ->> 'allowed' IS DISTINCT FROM 'true'
     OR (v_result ->> 'remaining')::INTEGER <> 0 THEN
    RAISE EXCEPTION 'Second API key request was not allowed at the configured limit: %', v_result;
  END IF;

  v_result := public.consume_api_key_rate_limit(v_key_id, 2, 60);
  IF v_result ->> 'allowed' IS DISTINCT FROM 'false'
     OR (v_result ->> 'retry_after_seconds')::INTEGER < 1 THEN
    RAISE EXCEPTION 'API key request above the configured limit was not blocked: %', v_result;
  END IF;

  UPDATE public.api_key_rate_limits
     SET window_started_at = now() - interval '61 seconds'
   WHERE api_key_id = v_key_id;

  v_result := public.consume_api_key_rate_limit(v_key_id, 2, 60);
  IF v_result ->> 'allowed' IS DISTINCT FROM 'true'
     OR (v_result ->> 'remaining')::INTEGER <> 1 THEN
    RAISE EXCEPTION 'Expired API key rate-limit window did not reset: %', v_result;
  END IF;
END;
$api_key_rate_limit_assertions$;

DO $stripe_event_assertions$
DECLARE
  v_claim_status TEXT;
  v_completed BOOLEAN;
  v_failed BOOLEAN;
  v_attempt_count INTEGER;
  v_first_lease UUID;
  v_retry_lease UUID;
  v_stale_lease UUID;
  v_reclaimed_lease UUID;
BEGIN
  v_first_lease := gen_random_uuid();
  v_claim_status := public.claim_stripe_webhook_event('evt-functional-processed-0001','invoice.payment_succeeded',v_first_lease);
  IF v_claim_status IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'First Stripe delivery was not claimed'; END IF;

  v_claim_status := public.claim_stripe_webhook_event('evt-functional-processed-0001','invoice.payment_succeeded',gen_random_uuid());
  IF v_claim_status IS DISTINCT FROM 'in_progress' THEN RAISE EXCEPTION 'Duplicate active Stripe event was not rejected'; END IF;

  v_claim_status := public.claim_stripe_webhook_event('evt-functional-processed-0001','invoice.payment_failed',gen_random_uuid());
  IF v_claim_status IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'Stripe event ID/type conflict was not rejected'; END IF;

  v_completed := public.complete_stripe_webhook_event('evt-functional-processed-0001',gen_random_uuid());
  IF v_completed IS DISTINCT FROM FALSE THEN RAISE EXCEPTION 'Foreign lease completed event'; END IF;

  v_completed := public.complete_stripe_webhook_event('evt-functional-processed-0001',v_first_lease);
  IF v_completed IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Current Stripe lease could not complete event'; END IF;

  v_claim_status := public.claim_stripe_webhook_event('evt-functional-processed-0001','invoice.payment_succeeded',gen_random_uuid());
  IF v_claim_status IS DISTINCT FROM 'processed' THEN RAISE EXCEPTION 'Processed Stripe event was claimed again'; END IF;

  v_retry_lease := gen_random_uuid();
  v_claim_status := public.claim_stripe_webhook_event('evt-functional-retry-0001','invoice.payment_failed',v_retry_lease);
  IF v_claim_status IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'First retryable event was not claimed'; END IF;

  v_failed := public.fail_stripe_webhook_event('evt-functional-retry-0001',v_retry_lease,'Synthetic transient failure');
  IF v_failed IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Current lease could not mark retryable failure'; END IF;

  v_first_lease := v_retry_lease;
  v_retry_lease := gen_random_uuid();
  v_claim_status := public.claim_stripe_webhook_event('evt-functional-retry-0001','invoice.payment_failed',v_retry_lease);
  IF v_claim_status IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'Failed event was not eligible for retry'; END IF;

  SELECT attempt_count INTO v_attempt_count FROM public.stripe_webhook_events WHERE event_id = 'evt-functional-retry-0001';
  IF v_attempt_count <> 2 THEN RAISE EXCEPTION 'Stripe retry attempt counter is incorrect: %', v_attempt_count; END IF;

  v_completed := public.complete_stripe_webhook_event('evt-functional-retry-0001',v_first_lease);
  IF v_completed IS DISTINCT FROM FALSE THEN RAISE EXCEPTION 'Superseded retry lease completed event'; END IF;

  v_completed := public.complete_stripe_webhook_event('evt-functional-retry-0001',v_retry_lease);
  IF v_completed IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Current retry lease could not complete event'; END IF;

  v_stale_lease := gen_random_uuid();
  v_claim_status := public.claim_stripe_webhook_event('evt-functional-stale-0001','customer.subscription.updated',v_stale_lease);
  IF v_claim_status IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'Initial stale-lease event was not claimed'; END IF;

  UPDATE public.stripe_webhook_events SET locked_at = now() - interval '16 minutes' WHERE event_id = 'evt-functional-stale-0001';

  v_reclaimed_lease := gen_random_uuid();
  v_claim_status := public.claim_stripe_webhook_event('evt-functional-stale-0001','customer.subscription.updated',v_reclaimed_lease);
  IF v_claim_status IS DISTINCT FROM 'claimed' THEN RAISE EXCEPTION 'Expired Stripe lease was not reclaimed'; END IF;
  IF v_stale_lease = v_reclaimed_lease THEN RAISE EXCEPTION 'Reclaimed delivery did not receive a fresh lease token'; END IF;

  v_completed := public.complete_stripe_webhook_event('evt-functional-stale-0001',v_stale_lease);
  IF v_completed IS DISTINCT FROM FALSE THEN RAISE EXCEPTION 'Old lease completed a reclaimed event'; END IF;

  v_completed := public.complete_stripe_webhook_event('evt-functional-stale-0001',v_reclaimed_lease);
  IF v_completed IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Current reclaimed lease could not complete event'; END IF;
END;
$stripe_event_assertions$;

DO $checkout_attempt_assertions$
DECLARE
  v_org_id UUID := '30000000-0000-0000-0000-000000000001';
  v_first_lease UUID := gen_random_uuid();
  v_reclaimed_lease UUID := gen_random_uuid();
  v_foreign_lease UUID := gen_random_uuid();
  v_first JSONB;
  v_in_progress JSONB;
  v_reclaimed JSONB;
  v_ready JSONB;
  v_conflict JSONB;
  v_new_after_expiry JSONB;
  v_completed BOOLEAN;
  v_attempt_id UUID;
  v_new_attempt_id UUID;
  v_idempotency_key TEXT;
  v_reclaimed_key TEXT;
BEGIN
  v_first := public.claim_checkout_attempt(
    v_org_id, 'starter', 'price_checkout_starter_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', v_first_lease
  );
  IF v_first ->> 'status' IS DISTINCT FROM 'claimed' THEN
    RAISE EXCEPTION 'Initial checkout request was not claimed: %', v_first;
  END IF;

  v_attempt_id := (v_first ->> 'attempt_id')::uuid;
  v_idempotency_key := v_first ->> 'idempotency_key';

  v_in_progress := public.claim_checkout_attempt(
    v_org_id, 'starter', 'price_checkout_starter_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', gen_random_uuid()
  );
  IF v_in_progress ->> 'status' IS DISTINCT FROM 'in_progress' THEN
    RAISE EXCEPTION 'Concurrent checkout request was not rejected: %', v_in_progress;
  END IF;

  UPDATE public.checkout_attempts
     SET lease_expires_at = now() - interval '1 second'
   WHERE id = v_attempt_id;

  v_reclaimed := public.claim_checkout_attempt(
    v_org_id, 'starter', 'price_checkout_starter_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', v_reclaimed_lease
  );
  IF v_reclaimed ->> 'status' IS DISTINCT FROM 'claimed' THEN
    RAISE EXCEPTION 'Expired checkout lease was not reclaimed: %', v_reclaimed;
  END IF;

  v_reclaimed_key := v_reclaimed ->> 'idempotency_key';
  IF (v_reclaimed ->> 'attempt_id')::uuid IS DISTINCT FROM v_attempt_id
     OR v_reclaimed_key IS DISTINCT FROM v_idempotency_key THEN
    RAISE EXCEPTION 'Reclaim changed the attempt ID or Stripe idempotency key';
  END IF;

  v_completed := public.complete_checkout_attempt(
    v_attempt_id,
    v_first_lease,
    'cs_test_stale_checkout_lease',
    'https://checkout.stripe.com/c/pay/cs_test_stale_checkout_lease',
    now() + interval '12 hours'
  );
  IF v_completed IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'A stale checkout lease completed a reclaimed attempt';
  END IF;

  v_completed := public.complete_checkout_attempt(
    v_attempt_id,
    v_reclaimed_lease,
    'cs_test_checkout_idempotent_001',
    'https://checkout.stripe.com/c/pay/cs_test_checkout_idempotent_001',
    now() + interval '12 hours'
  );
  IF v_completed IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Current checkout lease could not persist the Stripe Session';
  END IF;

  v_ready := public.claim_checkout_attempt(
    v_org_id, 'starter', 'price_checkout_starter_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', gen_random_uuid()
  );
  IF v_ready ->> 'status' IS DISTINCT FROM 'ready'
     OR v_ready ->> 'checkout_url' IS DISTINCT FROM
       'https://checkout.stripe.com/c/pay/cs_test_checkout_idempotent_001' THEN
    RAISE EXCEPTION 'A repeated request did not reuse the same Checkout Session: %', v_ready;
  END IF;

  v_conflict := public.claim_checkout_attempt(
    v_org_id, 'pro', 'price_checkout_pro_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', gen_random_uuid()
  );
  IF v_conflict ->> 'status' IS DISTINCT FROM 'conflict' THEN
    RAISE EXCEPTION 'A different plan bypassed the active checkout attempt: %', v_conflict;
  END IF;

  UPDATE public.checkout_attempts
     SET session_expires_at = now() - interval '1 second'
   WHERE id = v_attempt_id;

  v_new_after_expiry := public.claim_checkout_attempt(
    v_org_id, 'starter', 'price_checkout_starter_test', NULL, 'https://app.example.test/billing?success=1', 'https://app.example.test/billing', gen_random_uuid()
  );
  IF v_new_after_expiry ->> 'status' IS DISTINCT FROM 'claimed' THEN
    RAISE EXCEPTION 'An expired Checkout Session did not allow a new attempt: %', v_new_after_expiry;
  END IF;

  v_new_attempt_id := (v_new_after_expiry ->> 'attempt_id')::uuid;
  IF v_new_attempt_id = v_attempt_id
     OR v_new_after_expiry ->> 'idempotency_key' = v_idempotency_key THEN
    RAISE EXCEPTION 'An expired Checkout Session did not receive a fresh attempt and idempotency key';
  END IF;

  DELETE FROM public.checkout_attempts WHERE org_id = v_org_id;
END;
$checkout_attempt_assertions$;

RESET ROLE;
ROLLBACK;
