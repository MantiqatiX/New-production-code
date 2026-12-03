-- Supabase integration tests for tenant isolation, notification acknowledgements,
-- and invitation acceptance consistency.
-- Run after `supabase db reset` has applied the full timestamped migration chain:
--   supabase test db

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

BEGIN;

SELECT extensions.plan(12);

-- Deterministic test identities. Auth triggers create their profile rows.
INSERT INTO auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    'authenticated', 'authenticated', 'tenant-a@example.test', '',
    now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
    now(), now()
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    'authenticated', 'authenticated', 'tenant-b@example.test', '',
    now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
    now(), now()
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    'authenticated', 'authenticated', 'unrelated@example.test', '',
    now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
    now(), now()
  );

INSERT INTO public.organizations (id, name, slug) VALUES
  ('10000000-0000-4000-8000-000000000010', 'Tenant A', 'tenant-a-test'),
  ('20000000-0000-4000-8000-000000000020', 'Tenant B', 'tenant-b-test');

INSERT INTO public.organization_members (org_id, user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001', 'owner'),
  ('10000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000002', 'owner'),
  ('20000000-0000-4000-8000-000000000020', '20000000-0000-4000-8000-000000000002', 'owner');

INSERT INTO public.notifications (id, user_id, type, title, message, read) VALUES
  ('10000000-0000-4000-8000-000000000030', '10000000-0000-4000-8000-000000000001', 'security', 'Tenant A notice', 'A message', false),
  ('20000000-0000-4000-8000-000000000030', '20000000-0000-4000-8000-000000000002', 'security', 'Tenant B notice', 'B message', false);

INSERT INTO public.invitations (id, org_id, email, token, role, invited_by, expires_at)
VALUES (
  '10000000-0000-4000-8000-000000000040',
  '10000000-0000-4000-8000-000000000010',
  'tenant-a@example.test',
  repeat('a', 64),
  'admin',
  '10000000-0000-4000-8000-000000000001',
  now() + interval '1 day'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

SELECT extensions.is(
  (SELECT count(*) FROM public.organizations),
  1::bigint,
  'tenant A can read only its own organization'
);

SELECT extensions.is(
  (SELECT count(*) FROM public.organization_members),
  2::bigint,
  'tenant A can read only membership rows belonging to its organization'
);

SELECT extensions.is(
  (SELECT count(*) FROM public.profiles),
  2::bigint,
  'tenant A can read profiles of members in its organization but not unrelated profiles'
);

SELECT extensions.is(
  (SELECT count(*) FROM public.notifications),
  1::bigint,
  'tenant A can read only its own notifications'
);

UPDATE public.notifications
   SET read = true
 WHERE id = '10000000-0000-4000-8000-000000000030';

SELECT extensions.ok(
  (SELECT read_at IS NOT NULL
     FROM public.notifications
    WHERE id = '10000000-0000-4000-8000-000000000030'),
  'marking a notification read also updates read_at through its trigger'
);

SELECT extensions.is(
  public.accept_invitation(repeat('a', 64))->>'error',
  'already_member',
  'an existing organization member cannot consume a duplicate invitation'
);

SELECT extensions.ok(
  (SELECT accepted_at IS NULL
     FROM public.invitations
    WHERE id = '10000000-0000-4000-8000-000000000040'),
  'a duplicate invitation remains pending and can be handled by an administrator'
);

SELECT extensions.ok(
  NOT has_function_privilege('authenticated', 'public.notify_new_member()', 'EXECUTE'),
  'authenticated users cannot directly execute trigger-only functions'
);

SELECT extensions.ok(
  has_schema_privilege('authenticated', 'app_private', 'USAGE')
    AND has_function_privilege('authenticated', 'app_private.user_org_ids()', 'EXECUTE')
    AND has_function_privilege('authenticated', 'app_private.user_org_role(uuid)', 'EXECUTE'),
  'authenticated users can execute the RLS helpers from the private schema'
);

SELECT extensions.ok(
  NOT has_schema_privilege('anon', 'app_private', 'USAGE')
    AND NOT has_function_privilege('anon', 'app_private.user_org_ids()', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'app_private.user_org_role(uuid)', 'EXECUTE'),
  'anonymous users cannot access or execute the private RLS helpers'
);

SELECT extensions.lives_ok(
  $pgtest$DELETE FROM public.organization_members
      WHERE org_id = '10000000-0000-4000-8000-000000000010'
        AND user_id = '20000000-0000-4000-8000-000000000002'$pgtest$,
  'an owner can be removed while another owner remains'
);

SELECT extensions.throws_ok(
  $pgtest$DELETE FROM public.organization_members
      WHERE org_id = '10000000-0000-4000-8000-000000000010'
        AND user_id = '10000000-0000-4000-8000-000000000001'$pgtest$,
  '23514',
  'An organization must retain at least one owner',
  'the final organization owner cannot be removed'
);

SELECT * FROM extensions.finish();

ROLLBACK;
