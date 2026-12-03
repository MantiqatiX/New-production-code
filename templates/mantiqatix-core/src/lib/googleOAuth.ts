import { supabase } from './supabaseClient';

export interface GoogleSignInOptions {
  /** Must be an exact redirect URL allow-listed in Supabase Auth. */
  redirectTo?: string;
}

export async function signInWithGoogle(options: GoogleSignInOptions = {}): Promise<void> {
  if (!supabase) throw new Error('SUPABASE_CLIENT_NOT_CONFIGURED');
  const fallbackRedirect = typeof window !== 'undefined'
    ? new URL(window.location.pathname, window.location.origin).toString()
    : undefined;
  const redirectTo = options.redirectTo || fallbackRedirect;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      ...(redirectTo ? { redirectTo } : {}),
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}

/** Revalidate a persisted session with Auth; reject missing or anonymous users. */
export async function getVerifiedSession() {
  if (!supabase) throw new Error('SUPABASE_CLIENT_NOT_CONFIGURED');
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) return null;
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user || userData.user.is_anonymous) {
    await supabase.auth.signOut().catch(() => undefined);
    return null;
  }
  return data.session;
}

export function subscribeToVerifiedAuth(
  callback: (session: Awaited<ReturnType<typeof getVerifiedSession>>) => void,
): () => void {
  if (!supabase) return () => undefined;
  let active = true;
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    queueMicrotask(async () => {
      if (!active) return;
      if (!session || session.user.is_anonymous) { callback(null); return; }
      try { callback(await getVerifiedSession()); }
      catch { callback(null); }
    });
  });
  return () => { active = false; data.subscription.unsubscribe(); };
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
