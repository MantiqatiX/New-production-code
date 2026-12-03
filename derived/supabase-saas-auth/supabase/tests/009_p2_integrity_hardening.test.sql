-- P2 migration regression checks.
-- Run after migrations 001-007 in the disposable Supabase-compatible CI database.

BEGIN;

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'owner@example.test', now(), '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000002', 'member@example.test', now(), '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000003', 'unverified@example.test', NULL, '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000004', 'other@example.test', now(), '{}'::jsonb),
  ('10000000-0000-4000-8000-000000000005', 'admin@example.test', now(), '{}'::jsonb);

INSERT INTO public.organizations (id, name, slug)
VALUES ('20000000-0000-4000-8000-000000000001', 'P2 Test Org', 'p2-test-org');

INSERT INTO public.organization_members (org_id, user_id, role)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'owner'
);

INSERT INTO public.invitations (org_id, email, token, role, expires_at)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'member@example.test', repeat('a', 64), 'member', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000001', 'unverified@example.test', repeat('b', 64), 'member', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000001', 'other@example.test', repeat('c', 64), 'member', now() - interval '1 day'),
  ('20000000-0000-4000-8000-000000000001', 'different@example.test', repeat('e', 64), 'member', now() + interval '1 day'),
  ('20000000-0000-4000-8000-000000000001', 'other@example.test', repeat('f', 64), 'owner', now() + interval '1 day');

INSERT INTO public.invitations (org_id, email, token, role, invited_by, expires_at)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  'owner-created-member@example.test',
  repeat('g', 64),
  'member',
  '10000000-0000-4000-8000-000000000001',
  now() + interval '1 day'
);

-- Valid invitation succeeds once and replays are rejected.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","email":"member@example.test"}', true);

DO $$
DECLARE
  result JSONB;
BEGIN
  result := public.accept_invitation(repeat('a', 64));
  IF result->>'org_id' <> '20000000-0000-4000-8000-000000000001'
     OR result->>'already_member' <> 'false' THEN
    RAISE EXCEPTION 'Valid invitation failed: %', result;
  END IF;

  result := public.accept_invitation(repeat('a', 64));
  IF result->>'error' <> 'invitation_already_used' THEN
    RAISE EXCEPTION 'Invitation replay was not rejected: %', result;
  END IF;
END;
$$;

-- An unverified identity cannot accept an invitation.
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","email":"unverified@example.test"}', true);
DO $$
DECLARE result JSONB;
BEGIN
  result := public.accept_invitation(repeat('b', 64));
  IF result->>'error' <> 'email_not_verified' THEN
    RAISE EXCEPTION 'Unverified email was not rejected: %', result;
  END IF;
END;
$$;

-- An invitation for another email cannot be accepted.
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated","email":"other@example.test"}', true);
DO $$
DECLARE result JSONB;
BEGIN
  result := public.accept_invitation(repeat('e', 64));
  IF result->>'error' <> 'invitation_email_mismatch' THEN
    RAISE EXCEPTION 'Email mismatch was not rejected: %', result;
  END IF;
END;
$$;

-- An expired invitation cannot be accepted.
DO $$
DECLARE result JSONB;
BEGIN
  result := public.accept_invitation(repeat('c', 64));
  IF result->>'error' <> 'invitation_expired' THEN
    RAISE EXCEPTION 'Expired invitation was not rejected: %', result;
  END IF;

  result := public.accept_invitation(repeat('f', 64));
  IF result->>'error' <> 'invalid_invitation_role' THEN
    RAISE EXCEPTION 'Owner-role invitation was not rejected: %', result;
  END IF;

  result := public.accept_invitation(repeat('9', 64));
  IF result->>'error' <> 'invalid_invitation' THEN
    RAISE EXCEPTION 'Unknown invitation token was not rejected: %', result;
  END IF;
END;
$$;
RESET ROLE;

-- Authenticated session without a user identity is rejected.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claims', '{}', true);
DO $$
DECLARE result JSONB;
BEGIN
  result := public.accept_invitation(repeat('a', 64));
  IF result->>'error' <> 'unauthorized' THEN
    RAISE EXCEPTION 'Missing authenticated identity was not rejected: %', result;
  END IF;
END;
$$;
RESET ROLE;

-- Notification trigger and org_id persistence.
DO $$
DECLARE notification_count INTEGER;
BEGIN
  SELECT count(*) INTO notification_count
  FROM public.notifications
  WHERE user_id = '10000000-0000-4000-8000-000000000001'
    AND org_id = '20000000-0000-4000-8000-000000000001'
    AND type = 'new_member'
    AND body LIKE '%joined P2 Test Org.%';

  IF notification_count <> 1 THEN
    RAISE EXCEPTION 'Expected one organization-scoped member notification, got %', notification_count;
  END IF;
END;
$$;

-- Anonymous callers can execute policy helper functions but see no memberships.
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claims', '{}', true);
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF (SELECT count(*) FROM auth.user_org_ids()) <> 0 THEN
    RAISE EXCEPTION 'Anonymous role unexpectedly resolved organization memberships';
  END IF;
  IF auth.user_org_role('20000000-0000-4000-8000-000000000001') IS NOT NULL THEN
    RAISE EXCEPTION 'Anonymous role unexpectedly resolved an organization role';
  END IF;

  BEGIN
    PERFORM public.accept_invitation(repeat('a', 64));
    RAISE EXCEPTION 'Anonymous role unexpectedly executed invitation acceptance';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;
RESET ROLE;

-- Invitation RLS must enforce the owner-only admin-invitation boundary.
-- The existing member-change guard requires an authenticated organization owner
-- to add an admin. Do not seed this row as postgres and bypass that user flow.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","email":"owner@example.test"}', true);
INSERT INTO public.organization_members (org_id, user_id, role)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000005',
  'admin'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000005","role":"authenticated","email":"admin@example.test"}', true);
DO $$
DECLARE blocked BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO public.invitations (org_id, email, role, invited_by)
    VALUES (
      '20000000-0000-4000-8000-000000000001',
      'unauthorized-admin@example.test',
      'admin',
      '10000000-0000-4000-8000-000000000005'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    blocked := TRUE;
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Admin was allowed to issue an admin invitation';
  END IF;
END;
$$;

-- Admins cannot promote an owner-created member invitation to admin.
DO $$
DECLARE blocked BOOLEAN := FALSE;
BEGIN
  BEGIN
    UPDATE public.invitations
       SET role = 'admin'
     WHERE token = repeat('g', 64);
  EXCEPTION WHEN insufficient_privilege THEN
    blocked := TRUE;
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Admin was allowed to update an invitation to admin';
  END IF;
END;
$$;

-- Admins can still invite ordinary members.
INSERT INTO public.invitations (org_id, email, role, invited_by)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  'allowed-member@example.test',
  'member',
  '10000000-0000-4000-8000-000000000005'
);

-- Ordinary members cannot create invitations.
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","email":"member@example.test"}', true);
DO $$
DECLARE blocked BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO public.invitations (org_id, email, role, invited_by)
    VALUES (
      '20000000-0000-4000-8000-000000000001',
      'blocked-member@example.test',
      'member',
      '10000000-0000-4000-8000-000000000002'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    blocked := TRUE;
  END;
  IF NOT blocked THEN
    RAISE EXCEPTION 'Ordinary member was allowed to create an invitation';
  END IF;
END;
$$;
RESET ROLE;

-- Owners retain permission to issue admin invitations.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","email":"owner@example.test"}', true);
INSERT INTO public.invitations (org_id, email, role, invited_by)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  'owner-appointed-admin@example.test',
  'admin',
  '10000000-0000-4000-8000-000000000001'
);
RESET ROLE;

-- API key data is immutable apart from one-way revocation.
INSERT INTO public.api_keys (
  id, org_id, user_id, name, key_hash, key_prefix
)
VALUES (
  '30000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'P2 test key',
  repeat('d', 64),
  'sk_live_tes...'
);

DO $$
DECLARE blocked BOOLEAN := FALSE;
BEGIN
  BEGIN
    UPDATE public.api_keys SET name = 'tampered'
    WHERE id = '30000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN insufficient_privilege THEN
    blocked := TRUE;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'API key name mutation was not blocked'; END IF;
END;
$$;

UPDATE public.api_keys
SET revoked_at = now()
WHERE id = '30000000-0000-4000-8000-000000000001';

DO $$
DECLARE blocked BOOLEAN := FALSE;
BEGIN
  BEGIN
    UPDATE public.api_keys SET revoked_at = NULL
    WHERE id = '30000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN insufficient_privilege THEN
    blocked := TRUE;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'API key revocation reversal was not blocked'; END IF;
END;
$$;

-- All explicitly supported Stripe statuses persist; unknown states fail.
DO $$
DECLARE
  status_value TEXT;
  allowed_statuses TEXT[] := ARRAY[
    'trialing', 'active', 'past_due', 'canceled',
    'incomplete', 'incomplete_expired', 'unpaid', 'paused'
  ];
BEGIN
  FOREACH status_value IN ARRAY allowed_statuses LOOP
    INSERT INTO public.subscriptions (org_id, plan, status)
    VALUES ('20000000-0000-4000-8000-000000000001', 'pro', status_value);
  END LOOP;

  BEGIN
    INSERT INTO public.subscriptions (org_id, plan, status)
    VALUES ('20000000-0000-4000-8000-000000000001', 'pro', 'not_a_stripe_status');
    RAISE EXCEPTION 'Unknown subscription status was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END;
$$;

ROLLBACK;
