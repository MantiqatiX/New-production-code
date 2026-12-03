-- Migration 006: Align notification schema with API and member-join trigger.
-- Keep the original body/read_at columns for compatibility with existing clients.

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS message TEXT,
  ADD COLUMN IF NOT EXISTS read BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE public.notifications
   SET message = COALESCE(message, body),
       read = COALESCE(read_at IS NOT NULL, FALSE)
 WHERE message IS NULL
    OR read IS DISTINCT FROM COALESCE(read_at IS NOT NULL, FALSE);

CREATE INDEX IF NOT EXISTS idx_notifications_org_id
  ON public.notifications (org_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.sync_notification_compat_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.message := COALESCE(NEW.message, NEW.body);
    NEW.body := COALESCE(NEW.body, NEW.message);
    IF NEW.read_at IS NOT NULL THEN
      NEW.read := TRUE;
    END IF;
    IF NEW.read THEN
      NEW.read_at := COALESCE(NEW.read_at, now());
    END IF;
  ELSE
    IF NEW.read IS DISTINCT FROM OLD.read THEN
      IF NEW.read THEN
        NEW.read_at := COALESCE(NEW.read_at, now());
      ELSE
        NEW.read_at := NULL;
      END IF;
    ELSIF NEW.read_at IS DISTINCT FROM OLD.read_at THEN
      NEW.read := NEW.read_at IS NOT NULL;
    END IF;

    IF NEW.message IS DISTINCT FROM OLD.message THEN
      NEW.body := NEW.message;
    ELSIF NEW.body IS DISTINCT FROM OLD.body THEN
      NEW.message := NEW.body;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_notifications_compat_fields ON public.notifications;
CREATE TRIGGER tr_notifications_compat_fields
  BEFORE INSERT OR UPDATE ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_notification_compat_fields();

CREATE OR REPLACE FUNCTION public.notify_new_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_new_member_name TEXT;
  v_org_name TEXT;
  v_admin RECORD;
  v_message TEXT;
BEGIN
  IF TG_OP <> 'INSERT' OR NEW.role = 'owner' THEN
    RETURN NEW;
  END IF;

  SELECT full_name INTO v_new_member_name
    FROM public.profiles
   WHERE id = NEW.user_id;

  SELECT name INTO v_org_name
    FROM public.organizations
   WHERE id = NEW.org_id;

  v_message := COALESCE(v_new_member_name, 'Someone')
    || ' joined '
    || COALESCE(v_org_name, 'your organization')
    || '.';

  FOR v_admin IN
    SELECT user_id
      FROM public.organization_members
     WHERE org_id = NEW.org_id
       AND role IN ('owner', 'admin')
       AND user_id <> NEW.user_id
  LOOP
    INSERT INTO public.notifications
      (user_id, org_id, type, title, body, message, read)
    VALUES
      (v_admin.user_id, NEW.org_id, 'new_member', 'New member joined', v_message, v_message, FALSE);
  END LOOP;

  RETURN NEW;
END;
$$;
