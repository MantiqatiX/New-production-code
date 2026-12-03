-- P1 security regression tests for the disposable PostgreSQL compatibility CI.
-- This is not a substitute for the Supabase-hosted Auth/OAuth/email runtime checks.
\set ON_ERROR_STOP on
BEGIN;

-- Seed fixtures with the trusted role so the tests below exercise the actual
-- authenticated database role, RLS policies, and trigger guards.
SELECT set_config('request.jwt.claim.role', 'service_role', true);

INSERT INTO auth.users (
  id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data
) VALUES
  ('10000000-0000-4000-8000-000000000001', 'p1-owner@example.test', now(), '{"provider":"email"}', '{}'),
  ('10000000-0000-4000-8000-000000000002', 'p1-admin@example.test', now(), '{"provider":"email"}', '{}'),
  ('10000000-0000-4000-8000-000000000003', 'p1-invitee@example.test', now(), '{"provider":"email"}', '{}'),
  ('10000000-0000-4000-8000-000000000004', 'p1-other@example.test', now(), '{"provider":"email"}', '{}'),
  ('10000000-0000-4000-8000-000000000005', 'p1-unverified@example.test', NULL, '{"provider":"email"}', '{}')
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
  ('20000000-0000-4000-8000-000000000001', 'p1-unverified@example.test', repeat('f', 64), 'member', '10000000-0000-4000-8000-000000000001', now() + interval '1 day');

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

-- Matching, confirmed invitee accepts the invitation.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","email":"p1-invitee@example.test"}',
  true
);

DO $$
DECLARE
  result JSONB;
BEGIN
  result := public.accept_invitation(repeat('a', 64));
  IF result->>'org_id' IS DISTINCT FROM '20000000-0000-4000-8000-000000000001' THEN
    RAISE EXCEPTION 'Matching invitee could not accept invitation: %', result;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members
     WHERE org_id = '20000000-0000-4000-8000-000000000001'
       AND user_id = '10000000-0000-4000-8000-000000000003'
       AND role = 'member'
  ) THEN
    RAISE EXCEPTION 'Invitation did not create the intended membership';
  END IF;
END;
$$;
RESET ROLE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.invitations
     WHERE token = repeat('a', 64) AND accepted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Successful invitation acceptance did not consume the token';
  END IF;
END;
$$;

-- The same accepted token is idempotent for the member created by it.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","email":"p1-invitee@example.test"}',
  true
);
DO $$
DECLARE result JSONB;
BEGIN
  result := public.accept_invitation(repeat('a', 64));
  IF result->>'already_member' IS DISTINCT FROM 'true' OR result ? 'error' THEN
    RAISE EXCEPTION 'Repeated invitation acceptance was not idempotent: %', result;
  END IF;
END;
$$;
RESET ROLE;

-- Email mismatch, expiry and unverified addresses are rejected.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated","email":"p1-other@example.test"}',
  true
);
DO $$
BEGIN
  IF public.accept_invitation(repeat('b', 64))->>'error' IS DISTINCT FROM 'invitation_email_mismatch' THEN
    RAISE EXCEPTION 'Invitation email mismatch was not rejected';
  END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","email":"p1-invitee@example.test"}',
  true
);
DO $$
BEGIN
  IF public.accept_invitation(repeat('c', 64))->>'error' IS DISTINCT FROM 'invitation_expired' THEN
    RAISE EXCEPTION 'Expired invitation was not rejected';
  END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000005","role":"authenticated","email":"p1-unverified@example.test"}',
  true
);
DO $$
BEGIN
  IF public.accept_invitation(repeat('f', 64))->>'error' IS DISTINCT FROM 'email_not_verified' THEN
    RAISE EXCEPTION 'Unverified email was allowed to accept an organization invitation';
  END IF;
END;
$$;
RESET ROLE;

-- A non-member cannot create memberships or invitations.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated","email":"p1-other@example.test"}',
  true
);
DO $$
DECLARE
  blocked BOOLEAN := FALSE;
BEGIN
  BEGIN
    INSERT INTO public.invitations (org_id, email, role, invited_by)
    VALUES (
      '20000000-0000-4000-8000-000000000001',
      'p1-forged-invite@example.test',
      'member',
      '10000000-0000-4000-8000-000000000004'
    );
    RAISE EXCEPTION 'Non-member created an organization invitation';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN blocked := TRUE;
  END;

  IF NOT blocked THEN
    RAISE EXCEPTION 'Non-member invitation-denial assertion did not run';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.invitations
     WHERE email = 'p1-forged-invite@example.test'
  ) THEN
    RAISE EXCEPTION 'Rejected invitation was persisted';
  END IF;
END;
$$;
RESET ROLE;

-- An admin cannot invite another admin or assign the owner role directly.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","email":"p1-admin@example.test"}',
  true
);
DO $$
DECLARE
  invitation_blocked BOOLEAN := FALSE;
  membership_blocked BOOLEAN := FALSE;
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
    RAISE EXCEPTION 'Admin created another admin invitation';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN invitation_blocked := TRUE;
  END;

  IF NOT invitation_blocked THEN
    RAISE EXCEPTION 'Admin invitation escalation check did not run';
  END IF;

  BEGIN
    INSERT INTO public.organization_members (org_id, user_id, role)
    VALUES (
      '20000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000004',
      'owner'
    );
    RAISE EXCEPTION 'Admin created an owner membership';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN membership_blocked := TRUE;
  END;

  IF NOT membership_blocked THEN
    RAISE EXCEPTION 'Admin owner-assignment check did not run';
  END IF;
END;
$$;
RESET ROLE;

-- An active member may revoke their own API key but cannot change its hash or
-- restore it after revocation.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated","email":"p1-invitee@example.test"}',
  true
);
DO $$
DECLARE
  blocked BOOLEAN := FALSE;
  error_code TEXT;
  error_message TEXT;
BEGIN
  BEGIN
    UPDATE public.api_keys
       SET key_hash = repeat('f', 64)
     WHERE id = '30000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_code = RETURNED_SQLSTATE, error_message = MESSAGE_TEXT;
    IF error_code = '42501' AND error_message = 'API key records are immutable except for revocation' THEN
      blocked := TRUE;
    ELSE
      RAISE;
    END IF;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Member could change API-key hash'; END IF;
END;
$$;

UPDATE public.api_keys
   SET revoked_at = now()
 WHERE id = '30000000-0000-4000-8000-000000000001';

DO $$
DECLARE
  blocked BOOLEAN := FALSE;
  error_code TEXT;
  error_message TEXT;
BEGIN
  BEGIN
    UPDATE public.api_keys
       SET revoked_at = NULL
     WHERE id = '30000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_code = RETURNED_SQLSTATE, error_message = MESSAGE_TEXT;
    IF error_code = 'P0001' AND error_message = 'API keys may only be revoked once' THEN
      blocked := TRUE;
    ELSE
      RAISE;
    END IF;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Revoked API key could be reactivated'; END IF;
END;
$$;
RESET ROLE;

-- The last owner cannot remove themselves; users cannot forge notifications,
-- but they can acknowledge their own notification.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","email":"p1-owner@example.test"}',
  true
);
DO $$
DECLARE
  blocked BOOLEAN := FALSE;
  error_code TEXT;
  error_message TEXT;
BEGIN
  BEGIN
    DELETE FROM public.organization_members
     WHERE org_id = '20000000-0000-4000-8000-000000000001'
       AND user_id = '10000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_code = RETURNED_SQLSTATE, error_message = MESSAGE_TEXT;
    IF error_code = '23514' AND error_message = 'The last organization owner cannot be removed' THEN
      blocked := TRUE;
    ELSE
      RAISE;
    END IF;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Last owner could be removed'; END IF;

  BEGIN
    UPDATE public.notifications
       SET title = 'Forged title'
     WHERE user_id = '10000000-0000-4000-8000-000000000001'
       AND type = 'p1_test';
    RAISE EXCEPTION 'User changed server-owned notification content';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  UPDATE public.notifications
     SET read_at = now()
   WHERE user_id = '10000000-0000-4000-8000-000000000001'
     AND type = 'p1_test';

  IF NOT EXISTS (
    SELECT 1 FROM public.notifications
     WHERE user_id = '10000000-0000-4000-8000-000000000001'
       AND type = 'p1_test'
       AND read_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'User could not mark their own notification as read';
  END IF;
END;
$$;
RESET ROLE;

-- Internal helper schema is usable by authenticated policies and unavailable
-- to anonymous callers; custom tenant helpers are not installed in auth.
DO $$
BEGIN
  IF to_regprocedure('private.user_org_ids()') IS NULL
     OR to_regprocedure('private.user_org_role(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Private tenant helper functions are missing';
  END IF;
  IF to_regprocedure('auth.user_org_ids()') IS NOT NULL
     OR to_regprocedure('auth.user_org_role(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'Custom tenant helpers were installed in the auth schema';
  END IF;
  IF NOT has_schema_privilege('authenticated', 'private', 'USAGE')
     OR has_schema_privilege('anon', 'private', 'USAGE') THEN
    RAISE EXCEPTION 'Private schema grants are not least-privilege';
  END IF;
  IF has_function_privilege('anon', 'private.user_org_ids()', 'EXECUTE')
     OR has_function_privilege('anon', 'private.user_org_role(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous users can execute private tenant helper functions';
  END IF;
  IF has_table_privilege('authenticated', 'public.notifications', 'DELETE') THEN
    RAISE EXCEPTION 'Authenticated users can delete notification history';
  END IF;
  IF has_function_privilege('authenticated', 'public.log_audit_event(uuid,uuid,text,text,text,jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated users can execute the privileged audit helper';
  END IF;
END;
$$;

ROLLBACK;
