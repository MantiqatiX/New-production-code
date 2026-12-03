import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type RuntimeEnv = Record<string, string | undefined>;
const viteEnv = (import.meta as any).env as RuntimeEnv | undefined;
const processEnv = typeof process !== 'undefined' ? process.env as RuntimeEnv : {};

export const OFFICIAL_SUPABASE_URL = String(
  viteEnv?.VITE_SUPABASE_URL || processEnv.VITE_SUPABASE_URL || processEnv.SUPABASE_URL || ''
).trim();

export const OFFICIAL_SUPABASE_PUBLISHABLE_KEY = String(
  viteEnv?.VITE_SUPABASE_PUBLISHABLE_KEY ||
  viteEnv?.VITE_SUPABASE_ANON_KEY ||
  processEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
  processEnv.VITE_SUPABASE_ANON_KEY ||
  processEnv.SUPABASE_ANON_KEY ||
  ''
).trim();

export const OFFICIAL_SUPABASE_PROJECT_REF = (() => {
  try { return new URL(OFFICIAL_SUPABASE_URL).hostname.split('.')[0] || ''; }
  catch { return ''; }
})();

const isAllowedUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname));
  } catch { return false; }
};

export const isSupabaseConfigured = Boolean(
  OFFICIAL_SUPABASE_URL && OFFICIAL_SUPABASE_PUBLISHABLE_KEY && isAllowedUrl(OFFICIAL_SUPABASE_URL)
);

/** Browser-safe client. Never put service-role or sb_secret keys in VITE_* variables. */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(OFFICIAL_SUPABASE_URL, OFFICIAL_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true },
    })
  : null;

export function getSupabaseConnectionStatus(): {
  configured: boolean; urlProvided: boolean; keyProvided: boolean;
  projectHost: string; projectRef: string;
} {
  let projectHost = '';
  try { projectHost = OFFICIAL_SUPABASE_URL ? new URL(OFFICIAL_SUPABASE_URL).host : ''; }
  catch { projectHost = ''; }
  return {
    configured: isSupabaseConfigured,
    urlProvided: Boolean(OFFICIAL_SUPABASE_URL),
    keyProvided: Boolean(OFFICIAL_SUPABASE_PUBLISHABLE_KEY),
    projectHost,
    projectRef: OFFICIAL_SUPABASE_PROJECT_REF,
  };
}
