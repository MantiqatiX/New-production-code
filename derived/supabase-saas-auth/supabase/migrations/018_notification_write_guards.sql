-- Migration 018: Notifications are system-generated; users may only mark them read.
-- RLS continues to limit updates to the current user's own notification rows.

REVOKE INSERT, UPDATE, DELETE ON TABLE public.notifications
  FROM PUBLIC, anon, authenticated;

GRANT UPDATE (read, read_at)
  ON TABLE public.notifications TO authenticated;

COMMENT ON COLUMN public.notifications.read IS
  'User-controlled acknowledgement state. Users may only change read/read_at fields.';
