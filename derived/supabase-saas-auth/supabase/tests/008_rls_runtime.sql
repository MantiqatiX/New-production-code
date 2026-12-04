-- Execute RLS policies as an authenticated non-superuser database role.
-- The fixture data is seeded by postgres; all reads and writes below run as
-- authenticated and therefore exercise PostgreSQL row-level security.

\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'rls-owner-one@ci.example', '{}'::jsonb),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'rls-owner-two@ci.example', '{}'::jsonb),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'rls-member-one@ci.example', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

SELECT set_config('request.jwt.claim.role', 'service_role', true);

INSERT INTO public.organizations (id, name, slug, plan) VALUES
  ('11111111-aaaa-4111-8111-111111111111', 'RLS tenant one', 'rls-tenant-one', 'pro'),
  ('22222222-bbbb-4222-8222-222222222222', 'RLS tenant two', 'rls-tenant-two', 'pro');

INSERT INTO public.organization_members (org_id, user_id, role) VALUES
  ('11111111-aaaa-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'owner'),
  ('11111111-aaaa-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'member'),
  ('22222222-bbbb-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'owner');

INSERT INTO public.subscriptions (org_id, plan, status)
VALUES
  ('11111111-aaaa-4111-8111-111111111111', 'pro', 'active'),
  ('22222222-bbbb-4222-8222-222222222222', 'pro', 'active');

INSERT INTO public.invitations (org_id, email, role, invited_by) VALUES
  ('11111111-aaaa-4111-8111-111111111111', 'invite-one@ci.example', 'member', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('22222222-bbbb-4222-8222-222222222222', 'invite-two@ci.example', 'member', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

INSERT INTO public.notifications (user_id, org_id, type, title, body)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-aaaa-4111-8111-111111111111', 'test', 'Owner one notice', 'Private to owner one'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-bbbb-4222-8222-222222222222', 'test', 'Owner two notice', 'Private to owner two');

INSERT INTO public.api_keys (org_id, user_id, name, key_hash, key_prefix)
VALUES
  ('11111111-aaaa-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Tenant one key', 'rls-key-hash-one', 'sk_one...'),
  ('22222222-bbbb-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Tenant two key', 'rls-key-hash-two', 'sk_two...');

INSERT INTO public.webhooks (org_id, url, secret, events)
VALUES
  ('11111111-aaaa-4111-8111-111111111111', 'https://tenant-one.example/hook', 'test-secret-one', ARRAY['member.joined']),
  ('22222222-bbbb-4222-8222-222222222222', 'https://tenant-two.example/hook', 'test-secret-two', ARRAY['member.joined']);

INSERT INTO public.audit_logs (org_id, user_id, action, resource_type)
VALUES
  ('11111111-aaaa-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'tenant.one', 'test'),
  ('22222222-bbbb-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'tenant.two', 'test');

-- Switch to the same database role used for authenticated PostgREST requests.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","email":"rls-owner-one@ci.example"}',
  true
);

DO $$
DECLARE
  _count INTEGER;
  _notification_id UUID;
  _insert_blocked BOOLEAN := FALSE;
  _forgery_blocked BOOLEAN := FALSE;
BEGIN
  SELECT count(*) INTO _count FROM public.organizations;
  IF _count <> 1 THEN
    RAISE EXCEPTION 'Organization RLS leaked tenants: expected 1 row, got %', _count;
  END IF;

  SELECT count(*) INTO _count FROM public.organization_members;
  IF _count <> 2 THEN
    RAISE EXCEPTION 'Membership RLS leaked tenants: expected 2 rows, got %', _count;
  END IF;

  SELECT count(*) INTO _count FROM public.profiles;
  IF _count <> 1 THEN
    RAISE EXCEPTION 'Profile RLS leaked other users: expected 1 row, got %', _count;
  END IF;

  SELECT count(*) INTO _count FROM public.subscriptions;
  IF _count <> 1 THEN
    RAISE EXCEPTION 'Subscription RLS leaked tenants: expected 1 row, got %', _count;
  END IF;

  SELECT count(*) INTO _count FROM public.invitations;
  IF _count <> 1 THEN
    RAISE EXCEPTION 'Invitation RLS leaked tenants: expected 1 row, got %', _count;
  END IF;

  SELECT count(id) INTO _count FROM public.api_keys;
  IF _count <> 1 THEN
    RAISE EXCEPTION 'API-key RLS leaked tenants: expected 1 row, got %', _count;
  END IF;

  -- Outbound webhook registrations contain server-side signing secrets.
  -- Authenticated browser roles are intentionally denied table access.
  IF has_table_privilege('authenticated', 'public.webhooks', 'SELECT') THEN
    RAISE EXCEPTION 'Authenticated users can read server-managed webhook registrations';
  END IF;

  SELECT count(*) INTO _count FROM public.audit_logs;
  IF _count <> 1 THEN
    RAISE EXCEPTION 'Audit-log RLS leaked tenants: expected 1 row, got %', _count;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.notifications
     WHERE user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ) THEN
    RAISE EXCEPTION 'Notification RLS exposed another user notification';
  END IF;

  SELECT id INTO _notification_id
    FROM public.notifications
   WHERE user_id = auth.uid()
   ORDER BY created_at DESC
   LIMIT 1;

  IF _notification_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated user cannot read own notifications';
  END IF;

  -- No authenticated INSERT policy exists for notifications.
  BEGIN
    INSERT INTO public.notifications (user_id, type, title, body)
    VALUES (auth.uid(), 'forged', 'Forged', 'This must not be inserted');
    RAISE EXCEPTION 'Notification INSERT was not blocked by RLS';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      _insert_blocked := TRUE;
  END;

  IF NOT _insert_blocked THEN
    RAISE EXCEPTION 'Notification INSERT RLS check did not run';
  END IF;

  -- The row-level UPDATE policy permits only read_at changes; the trigger
  -- rejects edits to title/body/type/data.
  BEGIN
    UPDATE public.notifications
       SET title = 'Forged notification title'
     WHERE id = _notification_id;
    RAISE EXCEPTION 'Notification content mutation was not blocked';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      _forgery_blocked := TRUE;
  END;

  IF NOT _forgery_blocked THEN
    RAISE EXCEPTION 'Notification content immutability check did not run';
  END IF;

  UPDATE public.notifications
     SET read_at = now()
   WHERE id = _notification_id;

  IF NOT EXISTS (
    SELECT 1 FROM public.notifications
     WHERE id = _notification_id AND read_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'User cannot mark own notification as read';
  END IF;

  RAISE NOTICE 'Authenticated RLS isolation tests passed';
END;
$$;

ROLLBACK;
