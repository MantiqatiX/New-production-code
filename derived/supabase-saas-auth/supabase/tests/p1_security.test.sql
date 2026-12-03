-- P1 database regression tests. Run with: supabase test db
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(18);

-- Disposable fixtures. The surrounding transaction rolls all data back.
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'p1-owner@example.test', 'test-only', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'p1-admin@example.test', 'test-only', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'p1-invitee@example.test', 'test-only', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'p1-other@example.test', 'test-only', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'p1-unverified@example.test', 'test-only', NULL, '{"provider":"email","providers":["email"]}', '{}', now(), now())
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

-- Invitation acceptance: correct user can join, and the operation is idempotent.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

SELECT extensions.is(
  public.accept_invitation(repeat('a', 64))->>'org_id',
  '20000000-0000-4000-8000-000000000001',
  'matching authenticated invitee accepts invitation'
);
SELECT extensions.is(
  (SELECT om.role FROM public.organization_members AS om
   WHERE om.org_id = '20000000-0000-4000-8000-000000000001'
     AND om.user_id = '10000000-0000-4000-8000-000000000003'),
  'member',
  'accepted invitation creates the invited membership role'
);
RESET ROLE;

SELECT extensions.ok(
  (SELECT i.accepted_at IS NOT NULL FROM public.invitations AS i WHERE i.token = repeat('a', 64)),
  'successful acceptance consumes the invitation'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT extensions.is(
  public.accept_invitation(repeat('a', 64))->>'already_member',
  'true',
  'repeated acceptance for the same member is idempotent'
);
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
SELECT extensions.is(
  public.accept_invitation(repeat('b', 64))->>'error',
  'invitation_email_mismatch',
  'invitation cannot be accepted by a different email'
);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT extensions.is(
  public.accept_invitation(repeat('c', 64))->>'error',
  'invitation_expired',
  'expired invitation is rejected'
);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
SELECT extensions.is(
  public.accept_invitation(repeat('f', 64))->>'error',
  'email_not_verified',
  'unverified email cannot accept an organization invitation'
);
RESET ROLE;

-- An admin cannot invite a second administrator through direct table access.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
SELECT throws_ok(
  $$INSERT INTO public.invitations (org_id, email, token, role, invited_by)
    VALUES ('20000000-0000-4000-8000-000000000001', 'p1-new-admin@example.test', repeat('e', 64), 'admin', '10000000-0000-4000-8000-000000000002')$$,
  '42501',
  'Only an owner can invite an admin',
  'admin cannot invite another admin'
);

-- An admin cannot assign the owner role by writing directly to memberships.
SELECT throws_ok(
  $$INSERT INTO public.organization_members (org_id, user_id, role)
    VALUES ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'owner')$$,
  '42501',
  'Owner role cannot be assigned through member insertion',
  'admin cannot create an owner membership'
);
RESET ROLE;

-- An active member can revoke their own key but cannot rewrite key identity or restore it.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
SELECT throws_ok(
  $$UPDATE public.api_keys SET key_hash = repeat('f', 64)
    WHERE id = '30000000-0000-4000-8000-000000000001'$$,
  '42501',
  'API key records are immutable except for revocation',
  'member cannot change API key hash'
);
SELECT lives_ok(
  $$UPDATE public.api_keys SET revoked_at = now()
    WHERE id = '30000000-0000-4000-8000-000000000001'$$,
  'member can revoke their own API key'
);
SELECT throws_ok(
  $$UPDATE public.api_keys SET revoked_at = NULL
    WHERE id = '30000000-0000-4000-8000-000000000001'$$,
  'P0001',
  'API keys may only be revoked once',
  'revoked API key cannot be reactivated by member'
);
RESET ROLE;

-- Last-owner protection and least-privilege function grants.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT throws_ok(
  $$DELETE FROM public.organization_members
    WHERE org_id = '20000000-0000-4000-8000-000000000001'
      AND user_id = '10000000-0000-4000-8000-000000000001'$$,
  '23514',
  'The last organization owner cannot be removed',
  'last owner cannot remove themselves and orphan the organization'
);
RESET ROLE;

-- Notification payload is server-owned; users may only mark their own rows read.
INSERT INTO public.notifications (user_id, org_id, type, title, body, data)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'p1_test',
  'Original title',
  'Original body',
  '{"safe":true}'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT throws_ok(
  $UPDATE public.notifications SET title = 'Forged title'
    WHERE user_id = '10000000-0000-4000-8000-000000000001' AND type = 'p1_test'$,
  '42501',
  'Notification fields are immutable; only read_at may be set',
  'user cannot forge notification content'
);
SELECT lives_ok(
  $UPDATE public.notifications SET read_at = now()
    WHERE user_id = '10000000-0000-4000-8000-000000000001' AND type = 'p1_test'$,
  'user can mark their own notification as read'
);
RESET ROLE;

SELECT extensions.ok(
  NOT has_table_privilege('authenticated', 'public.notifications', 'DELETE'),
  'authenticated users cannot delete notification rows directly'
);

SELECT extensions.ok(
  NOT has_function_privilege('authenticated', 'public.log_audit_event(uuid,uuid,text,text,text,jsonb)', 'EXECUTE'),
  'audit SECURITY DEFINER helper is not executable by authenticated users'
);
SELECT extensions.ok(
  NOT has_function_privilege('anon', 'private.user_org_ids()', 'EXECUTE'),
  'organization membership helper is not executable by anonymous users'
);

SELECT * FROM extensions.finish();
ROLLBACK;
