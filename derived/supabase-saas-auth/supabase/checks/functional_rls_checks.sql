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
     '{"provider":"email","providers":["email"]}', '{"full_name":"Other Tenant"}', now(), now());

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
     'admin', v_owner, now() + interval '1 day');

  INSERT INTO public.webhooks (org_id, url, secret, events)
  VALUES
    (v_org, 'https://example.test/webhook',
     'rls-functional-test-webhook-secret', ARRAY['member.joined']);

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
END;
$assertions$;

RESET ROLE;
ROLLBACK;
