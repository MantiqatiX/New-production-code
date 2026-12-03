-- P1 security regression tests for the derived Supabase SaaS starter.
-- Plain PostgreSQL SQL so this file runs in the repository's disposable CI database.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users (
  id, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES
  ('10000000-0000-4000-8000-000000000001', 'p1-owner@example.test', 'test-only', now(), '{"provider":"email"}', '{}', now(), now()),
  ('10000000-0000-4000-8000-000000000002', 'p1-admin@example.test', 'test-only', now(), '{"provider":"email"}', '{}', now(), now()),
  ('10000000-0000-4000-8000-000000000003', 'p1-invitee@example.test', 'test-only', now(), '{"provider":"email"}', '{}', now(), now()),
  ('10000000-0000-4000-8000-000000000004', 'p1-other@example.test', 'test-only', now(), '{"provider":"email"}', '{}', now(), now()),
  ('10000000-0000-4000-8000-000000000005', 'p1-unverified@example.test', 'test-only', NULL, '{"provider":"email"}', '{}', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.organizations (id, name, slug)
VALUES ('20000000-0000-4000-8000-000000000001', 'P1 Test Organization', 'p1-test-organization')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.organization_members (org_id, user_id, role) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'owner'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'admin')
ON CONFLICT (org_id, user_id) DO NOTHING;

INSERT INTO public.invitations (org_id, email, token, role, invited_by, expires_at)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'p1-invitee@example.test', repeat('a', 64), 'member', '10000000-0000-4000-8000-000000000001', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000001', 'someone-else@example.test', repeat('b', 64), 'member', '10000000-0000-4000-8000-000000000001', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000001', 'p1-invitee@example.test', repeat('c', 64), 'viewer', '10000000-0000-4000-8000-000000000001', now() - interval '1 day'),
  ('20000000-0000-4000-8000-000000000001', 'p1-unverified@example.test', repeat('f', 64), 'member', '10000000-0000-4000-8000-000000000001', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000001', 'p1-owner@example.test', repeat('g', 64), 'member', '10000000-0000-4000-8000-000000000001', now() + interval '1 day');

INSERT INTO public.api_keys (id, org_id, user_id, name, key_hash, key_prefix)
VALUES (
  '30000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000003',
  'P1 disposable test key',
  repeat('d', 64),
  'sk_test_'
);

INSERT INTO public.notifications (user_id, org_id, type, title, body, data)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'p1_test',
  'Original title',
  'Original body',
  '{"safe":true}'
);

INSERT INTO public.webhooks (org_id, url, secret, events)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  'https://p1-webhook.example.test/events',
  'p1-disposable-webhook-secret',
  ARRAY['member.joined']
);

-- A verified invited user accepts the invitation exactly once.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
DO $p1test$
DECLARE
  v_result JSONB;
BEGIN
  v_result := public.accept_invitation(repeat('a', 64));
  IF v_result ->> 'org_id' <> '20000000-0000-4000-8000-000000000001' THEN
    RAISE EXCEPTION 'Matching invitee failed to accept invitation: %', v_result;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members
     WHERE org_id = '20000000-0000-4000-8000-000000000001'
       AND user_id = '10000000-0000-4000-8000-000000000003'
       AND role = 'member'
  ) THEN
    RAISE EXCEPTION 'Accepted invitation did not create the expected membership';
  END IF;
END;
$p1test$;
RESET ROLE;

DO $p1test$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.invitations
     WHERE token = repeat('a', 64) AND accepted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Successful invitation was not consumed';
  END IF;
END;
$p1test$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
DO $p1test$
DECLARE
  v_result JSONB;
BEGIN
  v_result := public.accept_invitation(repeat('a', 64));
  IF v_result ->> 'already_member' <> 'true' THEN
    RAISE EXCEPTION 'Repeated invitation acceptance was not idempotent: %', v_result;
  END IF;
END;
$p1test$;

-- A user who already belongs to the organization must not consume a pending invite.
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
DO $p1test$
DECLARE
  v_result JSONB;
BEGIN
  v_result := public.accept_invitation(repeat('g', 64));
  IF v_result ->> 'already_member' <> 'true' OR v_result ? 'error' THEN
    RAISE EXCEPTION 'Existing member was not handled safely: %', v_result;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.invitations
     WHERE token = repeat('g', 64) AND accepted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Existing-member acceptance consumed a pending invitation';
  END IF;
END;
$p1test$;

-- A different email and an unverified email must not consume a token.
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
DO $p1test$
DECLARE
  v_result JSONB;
BEGIN
  v_result := public.accept_invitation(repeat('b', 64));
  IF v_result ->> 'error' <> 'invitation_email_mismatch' THEN
    RAISE EXCEPTION 'Mismatched email was not rejected: %', v_result;
  END IF;
END;
$p1test$;

-- An unrelated authenticated user cannot create even a normal member invitation.
DO $p1test$
DECLARE
  v_blocked BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO public.invitations (org_id, email, role, invited_by)
    VALUES (
      '20000000-0000-4000-8000-000000000001',
      'p1-forged-invite@example.test',
      'member',
      '10000000-0000-4000-8000-000000000004'
    );
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: non-member created an invitation';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Non-member invitation denial check did not run';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.invitations
     WHERE email = 'p1-forged-invite@example.test'
  ) THEN
    RAISE EXCEPTION 'Rejected non-member invitation was persisted';
  END IF;
END;
$p1test$;

SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
DO $p1test$
DECLARE
  v_result JSONB;
BEGIN
  v_result := public.accept_invitation(repeat('f', 64));
  IF v_result ->> 'error' <> 'email_not_verified' THEN
    RAISE EXCEPTION 'Unverified email was not rejected: %', v_result;
  END IF;
END;
$p1test$;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
DO $p1test$
DECLARE
  v_result JSONB;
BEGIN
  v_result := public.accept_invitation(repeat('c', 64));
  IF v_result ->> 'error' <> 'invitation_expired' THEN
    RAISE EXCEPTION 'Expired invitation was not rejected: %', v_result;
  END IF;
END;
$p1test$;
RESET ROLE;

-- Admins cannot invite another admin or assign owner privileges.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
DO $p1test$
BEGIN
  BEGIN
    INSERT INTO public.invitations (org_id, email, token, role, invited_by)
    VALUES (
      '20000000-0000-4000-8000-000000000001',
      'p1-new-admin@example.test',
      repeat('e', 64),
      'admin',
      '10000000-0000-4000-8000-000000000002'
    );
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: admin invited another admin';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      IF SQLERRM <> 'Only an owner can invite an admin' THEN RAISE; END IF;
  END;

  BEGIN
    INSERT INTO public.organization_members (org_id, user_id, role)
    VALUES (
      '20000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000004',
      'owner'
    );
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: admin created an owner';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      IF SQLERRM <> 'Owner role cannot be assigned through member insertion' THEN RAISE; END IF;
  END;
END;
$p1test$;
RESET ROLE;

-- The active member may revoke their own key but cannot alter key material or restore it.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
DO $p1test$
BEGIN
  BEGIN
    UPDATE public.api_keys
       SET key_hash = repeat('f', 64)
     WHERE id = '30000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: API-key hash changed';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  UPDATE public.api_keys
     SET revoked_at = now()
   WHERE id = '30000000-0000-4000-8000-000000000001';

  BEGIN
    UPDATE public.api_keys
       SET revoked_at = NULL
     WHERE id = '30000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: revoked API key was reactivated';
  EXCEPTION
    WHEN SQLSTATE 'P0001' THEN
      IF SQLERRM <> 'API keys may only be revoked once' THEN RAISE; END IF;
  END;
END;
$p1test$;
RESET ROLE;

-- The trusted server may still update API-key usage metadata, and a consumed
-- single-use token cannot recreate a member after that member is removed.
SELECT set_config('request.jwt.claim.role', 'service_role', true);
UPDATE public.api_keys
   SET last_used_at = now()
 WHERE id = '30000000-0000-4000-8000-000000000001';

DO $p1test$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.api_keys
     WHERE id = '30000000-0000-4000-8000-000000000001'
       AND last_used_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Service role could not update API-key usage metadata';
  END IF;
END;
$p1test$;

DELETE FROM public.organization_members
 WHERE org_id = '20000000-0000-4000-8000-000000000001'
   AND user_id = '10000000-0000-4000-8000-000000000003';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
DO $p1test$
DECLARE
  v_result JSONB;
BEGIN
  v_result := public.accept_invitation(repeat('a', 64));
  IF v_result ->> 'error' <> 'invitation_already_used' THEN
    RAISE EXCEPTION 'Consumed invitation recreated a removed member: %', v_result;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.organization_members
     WHERE org_id = '20000000-0000-4000-8000-000000000001'
       AND user_id = '10000000-0000-4000-8000-000000000003'
  ) THEN
    RAISE EXCEPTION 'Consumed invitation recreated a removed membership';
  END IF;
END;
$p1test$;
RESET ROLE;

-- A tenant cannot orphan its organization by removing its last owner.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
DO $p1test$
BEGIN
  BEGIN
    DELETE FROM public.organization_members
     WHERE org_id = '20000000-0000-4000-8000-000000000001'
       AND user_id = '10000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: last owner was deleted';
  EXCEPTION
    WHEN SQLSTATE '23514' THEN
      IF SQLERRM <> 'The last organization owner cannot be removed' THEN RAISE; END IF;
  END;

  BEGIN
    UPDATE public.notifications
       SET title = 'Forged title'
     WHERE user_id = '10000000-0000-4000-8000-000000000001'
       AND type = 'p1_test';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: notification content was changed';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      IF SQLERRM <> 'Notification fields are immutable; only read_at may be set' THEN RAISE; END IF;
  END;

  UPDATE public.notifications
     SET read_at = now()
   WHERE user_id = '10000000-0000-4000-8000-000000000001'
     AND type = 'p1_test';

  BEGIN
    UPDATE public.notifications
       SET read_at = now() + interval '1 day'
     WHERE user_id = '10000000-0000-4000-8000-000000000001'
       AND type = 'p1_test';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: notification read state changed twice';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      IF SQLERRM <> 'Notification read state may only transition once' THEN RAISE; END IF;
  END;

  IF NOT EXISTS (
    SELECT 1 FROM public.notifications
     WHERE user_id = '10000000-0000-4000-8000-000000000001'
       AND type = 'p1_test'
       AND read_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'User could not mark their own notification as read';
  END IF;
END;
$p1test$;
RESET ROLE;

-- Credential verifiers and webhook signing secrets are server-only.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
DO $p1test$
DECLARE
  v_blocked BOOLEAN := FALSE;
  v_text TEXT;
BEGIN
  IF has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated users can read API-key verifier hashes';
  END IF;
  IF NOT has_column_privilege('authenticated', 'public.api_keys', 'key_prefix', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated users cannot read safe API-key metadata';
  END IF;

  SELECT key_prefix INTO v_text
    FROM public.api_keys
   WHERE id = '30000000-0000-4000-8000-000000000001';
  IF v_text <> 'sk_test_' THEN
    RAISE EXCEPTION 'Safe API-key prefix was not readable';
  END IF;

  BEGIN
    SELECT key_hash INTO v_text
      FROM public.api_keys
     WHERE id = '30000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: client read API-key verifier';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'API-key verifier read denial did not execute';
  END IF;

  -- API key creation is performed only by the authenticated server route
  -- using the service-role client; browser roles cannot insert key rows.
  v_blocked := FALSE;
  BEGIN
    INSERT INTO public.api_keys (
      org_id, user_id, name, key_hash, key_prefix
    ) VALUES (
      '20000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      'Browser-created key',
      repeat('e', 64),
      'sk_browser_'
    );
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: authenticated client inserted an API key';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Browser-side API-key creation denial did not execute';
  END IF;

  IF has_table_privilege('authenticated', 'public.api_keys', 'INSERT')
     OR has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'INSERT') THEN
    RAISE EXCEPTION 'Authenticated users retain direct API-key insert privileges';
  END IF;

  IF has_table_privilege('authenticated', 'public.webhooks', 'SELECT')
     OR has_table_privilege('authenticated', 'public.webhooks', 'INSERT')
     OR has_table_privilege('authenticated', 'public.webhooks', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.webhooks', 'DELETE') THEN
    RAISE EXCEPTION 'Authenticated users retain direct webhook access';
  END IF;
  IF has_column_privilege('authenticated', 'public.webhooks', 'secret', 'SELECT')
     OR has_column_privilege('authenticated', 'public.webhooks', 'url', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated users can select server-managed webhook fields';
  END IF;

  v_blocked := FALSE;
  BEGIN
    SELECT url INTO v_text
      FROM public.webhooks
     WHERE org_id = '20000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: client read webhook endpoint metadata';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Webhook metadata access denial did not execute';
  END IF;

  v_blocked := FALSE;
  BEGIN
    SELECT secret INTO v_text
      FROM public.webhooks
     WHERE org_id = '20000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: client read webhook secret';
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Webhook secret read denial did not execute';
  END IF;

  IF has_table_privilege('anon', 'public.webhooks', 'SELECT')
     OR has_table_privilege('anon', 'public.webhooks', 'INSERT')
     OR has_table_privilege('anon', 'public.webhooks', 'UPDATE')
     OR has_table_privilege('anon', 'public.webhooks', 'DELETE') THEN
    RAISE EXCEPTION 'Anonymous users retain direct webhook access';
  END IF;
END;
$p1test$;
RESET ROLE;

-- Trusted function privileges and direct notification deletion are restricted.
DO $p1test$
BEGIN
  IF has_table_privilege('authenticated', 'public.notifications', 'DELETE') THEN
    RAISE EXCEPTION 'Authenticated users can delete notifications';
  END IF;
  IF has_function_privilege(
    'authenticated',
    'public.log_audit_event(uuid,uuid,text,text,text,jsonb)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Authenticated users can execute the privileged audit function';
  END IF;
  IF has_function_privilege('anon', 'private.user_org_ids()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous users can execute tenant helper functions';
  END IF;
END;
$p1test$;

-- Trusted service code retains full access to credential material.
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
DO $p1test$
DECLARE
  v_secret TEXT;
BEGIN
  SELECT secret INTO v_secret
    FROM public.webhooks
   WHERE org_id = '20000000-0000-4000-8000-000000000001';
  IF v_secret <> 'p1-disposable-webhook-secret' THEN
    RAISE EXCEPTION 'Trusted service role cannot read webhook signing secret';
  END IF;

  IF NOT has_column_privilege('service_role', 'public.api_keys', 'key_hash', 'SELECT') THEN
    RAISE EXCEPTION 'Trusted service role cannot read API-key verifier';
  END IF;
END;
$p1test$;
RESET ROLE;


-- Owner demotion/removal must serialize on the organization row before
-- counting owners, preventing concurrent requests from orphaning a tenant.
DO $p1test$
DECLARE
  v_definition TEXT;
BEGIN
  v_definition := pg_get_functiondef(
    'public.guard_organization_member_changes()'::regprocedure
  );
  IF v_definition NOT ILIKE '%FROM public.organizations%'
     OR v_definition NOT ILIKE '%FOR UPDATE%'
     OR v_definition NOT ILIKE '%v_owner_count%' THEN
    RAISE EXCEPTION 'Last-owner guard is missing its per-organization serialization lock';
  END IF;
END;
$p1test$;


-- Organization profile updates are allowed to members with an authorized role,
-- but subscription plan and immutable identity fields remain server-managed.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
DO $p1test$
DECLARE
  v_blocked BOOLEAN := FALSE;
BEGIN
  IF has_table_privilege('authenticated', 'public.organizations', 'UPDATE') THEN
    RAISE EXCEPTION 'Authenticated users retain table-level organization UPDATE';
  END IF;
  IF NOT has_column_privilege('authenticated', 'public.organizations', 'name', 'UPDATE') THEN
    RAISE EXCEPTION 'Authenticated organization owner cannot update the organization name';
  END IF;
  IF has_column_privilege('authenticated', 'public.organizations', 'plan', 'UPDATE') THEN
    RAISE EXCEPTION 'Authenticated users can update the server-managed subscription plan';
  END IF;

  UPDATE public.organizations
     SET name = 'P1 Organization Updated'
   WHERE id = '20000000-0000-4000-8000-000000000001';

  BEGIN
    UPDATE public.organizations
       SET plan = 'enterprise'
     WHERE id = '20000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: authenticated user changed organization plan';
  EXCEPTION
    WHEN insufficient_privilege THEN v_blocked := TRUE;
  END;

  IF NOT v_blocked THEN
    RAISE EXCEPTION 'Server-managed organization plan write was not blocked';
  END IF;
END;
$p1test$;
RESET ROLE;



-- Webhook registrations include signing secrets and must be inaccessible to
-- browser roles; only the trusted server role may manage them.
DO $p1test$
BEGIN
  IF has_table_privilege('anon', 'public.webhooks', 'SELECT')
     OR has_table_privilege('anon', 'public.webhooks', 'INSERT')
     OR has_table_privilege('anon', 'public.webhooks', 'UPDATE')
     OR has_table_privilege('anon', 'public.webhooks', 'DELETE')
     OR has_table_privilege('authenticated', 'public.webhooks', 'SELECT')
     OR has_table_privilege('authenticated', 'public.webhooks', 'INSERT')
     OR has_table_privilege('authenticated', 'public.webhooks', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.webhooks', 'DELETE') THEN
    RAISE EXCEPTION 'Browser roles retain access to webhook registrations or signing secrets';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.webhooks', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.webhooks', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.webhooks', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.webhooks', 'DELETE') THEN
    RAISE EXCEPTION 'Service role cannot fully manage webhook registrations';
  END IF;

  IF NOT (
    SELECT c.relrowsecurity
      FROM pg_class AS c
      JOIN pg_namespace AS n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'webhooks'
  ) THEN
    RAISE EXCEPTION 'Webhook registrations must retain row-level security';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename = 'webhooks'
       AND policyname = 'Admins manage webhooks'
  ) THEN
    RAISE EXCEPTION 'Browser-facing webhook management policy still exists';
  END IF;
END;
$p1test$;


-- Initial workspace creation must lock the canonical user row before its
-- membership pre-check, otherwise simultaneous requests can create two orgs.
DO $p1test$
DECLARE
  v_definition TEXT;
BEGIN
  v_definition := pg_get_functiondef(
    'public.create_organization_with_owner(text)'::regprocedure
  );
  IF v_definition NOT ILIKE '%FROM auth.users%'
     OR v_definition NOT ILIKE '%FOR UPDATE%'
     OR v_definition NOT ILIKE '%User already belongs to an organization%' THEN
    RAISE EXCEPTION 'Organization bootstrap is missing per-user serialization';
  END IF;
END;
$p1test$;



-- API-key verifiers are server-only. Browsers can list safe metadata and
-- perform one-way revocation, while creation and all verifier access stay
-- behind the authenticated server route using service_role.
DO $p1test$
BEGIN
  IF has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'SELECT')
     OR has_column_privilege('anon', 'public.api_keys', 'key_hash', 'SELECT')
     OR has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'INSERT')
     OR has_column_privilege('authenticated', 'public.api_keys', 'key_hash', 'UPDATE') THEN
    RAISE EXCEPTION 'Browser clients retain access to API-key verifier hashes';
  END IF;

  IF NOT has_column_privilege('authenticated', 'public.api_keys', 'key_prefix', 'SELECT')
     OR NOT has_column_privilege('authenticated', 'public.api_keys', 'revoked_at', 'UPDATE') THEN
    RAISE EXCEPTION 'Authenticated users are missing safe API-key metadata or revocation access';
  END IF;

  IF has_table_privilege('authenticated', 'public.api_keys', 'INSERT')
     OR has_table_privilege('authenticated', 'public.api_keys', 'DELETE')
     OR has_table_privilege('anon', 'public.api_keys', 'SELECT') THEN
    RAISE EXCEPTION 'Browser roles retain forbidden API-key table privileges';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.api_keys', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.api_keys', 'INSERT')
     OR NOT has_table_privilege('service_role', 'public.api_keys', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.api_keys', 'DELETE') THEN
    RAISE EXCEPTION 'Service role is missing API-key management privileges';
  END IF;
END;
$p1test$;


-- Stripe subscription tenant/customer associations cannot be changed by a
-- later webhook upsert, including a concurrent ON CONFLICT DO UPDATE.
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role', 'service_role', true);

INSERT INTO public.organizations (id, name, slug)
VALUES (
  '20000000-0000-4000-8000-000000000002',
  'P1 Stripe Binding Alternate Organization',
  'p1-stripe-binding-alternate'
);

INSERT INTO public.subscriptions (
  org_id, stripe_subscription_id, stripe_customer_id, plan, status
) VALUES (
  '20000000-0000-4000-8000-000000000001',
  'sub_p1_immutable_binding_test',
  'cus_p1_immutable_binding_test',
  'starter',
  'active'
);

DO $p1test$
DECLARE
  v_org_change_blocked BOOLEAN := FALSE;
  v_customer_change_blocked BOOLEAN := FALSE;
BEGIN
  BEGIN
    UPDATE public.subscriptions
       SET org_id = '20000000-0000-4000-8000-000000000002'
     WHERE stripe_subscription_id = 'sub_p1_immutable_binding_test';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: Stripe subscription changed organizations';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_org_change_blocked := TRUE;
  END;

  BEGIN
    UPDATE public.subscriptions
       SET stripe_customer_id = 'cus_p1_attacker_controlled'
     WHERE stripe_subscription_id = 'sub_p1_immutable_binding_test';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: Stripe customer binding changed';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_customer_change_blocked := TRUE;
  END;

  IF NOT v_org_change_blocked OR NOT v_customer_change_blocked THEN
    RAISE EXCEPTION 'Stripe subscription tenant/customer immutability checks did not run';
  END IF;

  BEGIN
    UPDATE public.subscriptions
       SET stripe_subscription_id = 'sub_p1_tampered_binding_test'
     WHERE stripe_subscription_id = 'sub_p1_immutable_binding_test';
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: Stripe subscription identifier changed';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  -- Replayed/concurrent webhook UPSERTs enter the UPDATE trigger path too.
  BEGIN
    INSERT INTO public.subscriptions (
      org_id, stripe_subscription_id, stripe_customer_id, plan, status
    ) VALUES (
      '20000000-0000-4000-8000-000000000002',
      'sub_p1_immutable_binding_test',
      'cus_p1_attacker_controlled',
      'pro',
      'active'
    )
    ON CONFLICT (stripe_subscription_id)
    DO UPDATE SET
      org_id = EXCLUDED.org_id,
      stripe_customer_id = EXCLUDED.stripe_customer_id,
      plan = EXCLUDED.plan,
      status = EXCLUDED.status;
    RAISE EXCEPTION 'P1_ASSERT_NOT_BLOCKED: Stripe webhook UPSERT reassigned a bound subscription';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  IF NOT EXISTS (
    SELECT 1
      FROM public.subscriptions
     WHERE stripe_subscription_id = 'sub_p1_immutable_binding_test'
       AND org_id = '20000000-0000-4000-8000-000000000001'
       AND stripe_customer_id = 'cus_p1_immutable_binding_test'
  ) THEN
    RAISE EXCEPTION 'Stripe UPSERT attempt changed an immutable tenant/customer binding';
  END IF;

  -- Stripe lifecycle fields must remain mutable for legitimate webhook updates.
  UPDATE public.subscriptions
     SET status = 'past_due'
   WHERE stripe_subscription_id = 'sub_p1_immutable_binding_test';

  IF NOT EXISTS (
    SELECT 1
      FROM public.subscriptions
     WHERE stripe_subscription_id = 'sub_p1_immutable_binding_test'
       AND org_id = '20000000-0000-4000-8000-000000000001'
       AND stripe_customer_id = 'cus_p1_immutable_binding_test'
       AND status = 'past_due'
  ) THEN
    RAISE EXCEPTION 'Stripe subscription lifecycle update failed or changed its tenant binding';
  END IF;
END;
$p1test$;
RESET ROLE;

ROLLBACK;
