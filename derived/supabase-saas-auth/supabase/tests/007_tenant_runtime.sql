-- Runtime smoke tests for migrations 001-006 against a disposable PostgreSQL DB.
-- Run as the postgres test role after all migrations and schema contract tests.

DO $$
DECLARE
  _owner UUID := '11111111-1111-4111-8111-111111111111';
  _member UUID := '22222222-2222-4222-8222-222222222222';
  _admin UUID := '33333333-3333-4333-8333-333333333333';
  _ordinary UUID := '44444444-4444-4444-8444-444444444444';
  _wrong_email_user UUID := '55555555-5555-4555-8555-555555555555';
  _org_id UUID;
  _invite_token TEXT;
  _wrong_invite_token TEXT;
  _already_member_token TEXT;
  _expired_invite_token TEXT;
  _api_key_id UUID;
  _result JSONB;
  _notification_id UUID;
  _admin_escalation_blocked BOOLEAN := FALSE;
  _last_owner_removal_blocked BOOLEAN := FALSE;
  _notification_forgery_blocked BOOLEAN := FALSE;
  _api_key_mutation_blocked BOOLEAN := FALSE;
  _api_key_unrevoke_blocked BOOLEAN := FALSE;
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    (_owner, 'owner@ci.example', '{}'::jsonb),
    (_member, 'member@ci.example', '{}'::jsonb),
    (_admin, 'admin@ci.example', '{}'::jsonb),
    (_ordinary, 'ordinary@ci.example', '{}'::jsonb),
    (_wrong_email_user, 'wrong@ci.example', '{}'::jsonb)
  ON CONFLICT (id) DO NOTHING;

  -- Atomic workspace bootstrap: the owner row and organization appear together.
  PERFORM set_config('request.jwt.claim.sub', _owner::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', _owner, 'role', 'authenticated', 'email', 'owner@ci.example'
  )::text, true);

  _org_id := public.create_organization_with_owner('CI Tenant Workspace');

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members
     WHERE org_id = _org_id AND user_id = _owner AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Atomic workspace creation did not add the owner membership';
  END IF;

  -- An already-member user must not consume a new pending invitation.
  INSERT INTO public.invitations (org_id, email, role, invited_by)
  VALUES (_org_id, 'owner@ci.example', 'member', _owner)
  RETURNING token INTO _already_member_token;

  _result := public.accept_invitation(_already_member_token);
  IF _result ->> 'already_member' <> 'true'
     OR _result ? 'error' THEN
    RAISE EXCEPTION 'Existing member was not handled idempotently: %', _result;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.invitations
     WHERE token = _already_member_token AND accepted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Existing-member acceptance consumed the pending invitation';
  END IF;

  -- A matching invitation can only be accepted by the invited email identity.
  INSERT INTO public.invitations (org_id, email, role, invited_by)
  VALUES (_org_id, 'member@ci.example', 'member', _owner)
  RETURNING token INTO _invite_token;

  PERFORM set_config('request.jwt.claim.sub', _member::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', _member, 'role', 'authenticated', 'email', 'member@ci.example'
  )::text, true);

  _result := public.accept_invitation(_invite_token);
  IF _result ? 'error' OR (_result ->> 'org_id')::uuid <> _org_id THEN
    RAISE EXCEPTION 'Matching invitation was not accepted: %', _result;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members
     WHERE org_id = _org_id AND user_id = _member AND role = 'member'
  ) THEN
    RAISE EXCEPTION 'Invitation acceptance did not create membership';
  END IF;

  -- Retrying an already accepted invite is idempotent for its actual member.
  _result := public.accept_invitation(_invite_token);
  IF _result ->> 'already_member' <> 'true' OR _result ? 'error' THEN
    RAISE EXCEPTION 'Accepted invitation retry was not idempotent: %', _result;
  END IF;

  -- Expired invitations must remain unconsumed.
  INSERT INTO public.invitations (org_id, email, role, invited_by, expires_at)
  VALUES (_org_id, 'member@ci.example', 'member', _owner, now() - interval '1 minute')
  RETURNING token INTO _expired_invite_token;

  _result := public.accept_invitation(_expired_invite_token);
  IF _result ->> 'error' <> 'invitation_expired' THEN
    RAISE EXCEPTION 'Expired invitation was not rejected: %', _result;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.invitations
     WHERE token = _expired_invite_token AND accepted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Expired invitation was consumed';
  END IF;

  -- An unrelated signed-in email cannot consume an invitation.
  PERFORM set_config('request.jwt.claim.sub', _owner::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', _owner, 'role', 'authenticated', 'email', 'owner@ci.example'
  )::text, true);

  INSERT INTO public.invitations (org_id, email, role, invited_by)
  VALUES (_org_id, 'target@ci.example', 'member', _owner)
  RETURNING token INTO _wrong_invite_token;

  PERFORM set_config('request.jwt.claim.sub', _wrong_email_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', _wrong_email_user, 'role', 'authenticated', 'email', 'wrong@ci.example'
  )::text, true);

  _result := public.accept_invitation(_wrong_invite_token);
  IF _result ->> 'error' <> 'invitation_email_mismatch' THEN
    RAISE EXCEPTION 'Mismatched invitation email was not rejected: %', _result;
  END IF;

  -- Owner can appoint an admin and ordinary member.
  PERFORM set_config('request.jwt.claim.sub', _owner::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', _owner, 'role', 'authenticated', 'email', 'owner@ci.example'
  )::text, true);

  INSERT INTO public.organization_members (org_id, user_id, role)
  VALUES (_org_id, _admin, 'admin'), (_org_id, _ordinary, 'member');

  -- Admin must not be able to promote a member to owner.
  PERFORM set_config('request.jwt.claim.sub', _admin::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', _admin, 'role', 'authenticated', 'email', 'admin@ci.example'
  )::text, true);

  BEGIN
    UPDATE public.organization_members
       SET role = 'owner'
     WHERE org_id = _org_id AND user_id = _ordinary;
    RAISE EXCEPTION 'Admin privilege escalation was not blocked';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      _admin_escalation_blocked := TRUE;
  END;

  IF NOT _admin_escalation_blocked THEN
    RAISE EXCEPTION 'Admin privilege escalation check did not run';
  END IF;

  -- The final owner cannot remove or demote themselves.
  PERFORM set_config('request.jwt.claim.sub', _owner::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', _owner, 'role', 'authenticated', 'email', 'owner@ci.example'
  )::text, true);

  BEGIN
    DELETE FROM public.organization_members
     WHERE org_id = _org_id AND user_id = _owner;
    RAISE EXCEPTION 'Last owner removal was not blocked';
  EXCEPTION
    WHEN SQLSTATE '23514' THEN
      _last_owner_removal_blocked := TRUE;
  END;

  IF NOT _last_owner_removal_blocked THEN
    RAISE EXCEPTION 'Last owner protection check did not run';
  END IF;

  -- End users cannot forge notification content but can mark their own
  -- notification as read.
  SELECT id INTO _notification_id
    FROM public.notifications
   WHERE org_id = _org_id AND user_id = _owner
   ORDER BY created_at DESC
   LIMIT 1;

  IF _notification_id IS NULL THEN
    RAISE EXCEPTION 'Expected member-join notification was not created';
  END IF;

  BEGIN
    UPDATE public.notifications
       SET title = 'Forged title'
     WHERE id = _notification_id;
    RAISE EXCEPTION 'Notification content forgery was not blocked';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      _notification_forgery_blocked := TRUE;
  END;

  IF NOT _notification_forgery_blocked THEN
    RAISE EXCEPTION 'Notification immutability check did not run';
  END IF;

  UPDATE public.notifications
     SET read_at = now()
   WHERE id = _notification_id;

  IF NOT EXISTS (
    SELECT 1 FROM public.notifications
     WHERE id = _notification_id AND read_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Owner could not mark their notification as read';
  END IF;

  -- API keys are revocation-only for authenticated users.
  INSERT INTO public.api_keys (org_id, user_id, name, key_hash, key_prefix)
  VALUES (_org_id, _owner, 'CI runtime key', 'ci-runtime-key-hash', 'sk_ci...')
  RETURNING id INTO _api_key_id;

  BEGIN
    UPDATE public.api_keys
       SET key_hash = 'forged-key-hash'
     WHERE id = _api_key_id;
    RAISE EXCEPTION 'Authenticated API-key mutation was not blocked';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      _api_key_mutation_blocked := TRUE;
  END;

  IF NOT _api_key_mutation_blocked THEN
    RAISE EXCEPTION 'API-key immutability assertion did not execute';
  END IF;

  UPDATE public.api_keys
     SET revoked_at = now()
   WHERE id = _api_key_id;

  BEGIN
    UPDATE public.api_keys
       SET revoked_at = NULL
     WHERE id = _api_key_id;
    RAISE EXCEPTION 'API-key unrevocation was not blocked';
  EXCEPTION
    WHEN SQLSTATE '42501' THEN
      _api_key_unrevoke_blocked := TRUE;
  END;

  IF NOT _api_key_unrevoke_blocked THEN
    RAISE EXCEPTION 'API-key one-way revocation assertion did not execute';
  END IF;

  -- Trusted service-role operations may update last_used_at after requests.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  UPDATE public.api_keys
     SET last_used_at = now()
   WHERE id = _api_key_id;

  IF NOT EXISTS (
    SELECT 1 FROM public.api_keys
     WHERE id = _api_key_id AND last_used_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Service-role API-key usage update was blocked';
  END IF;

  RAISE NOTICE 'Runtime tenant/RLS checks passed for workspace %', _org_id;
END;
$$;
