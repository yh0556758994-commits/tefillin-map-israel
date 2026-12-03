import { Capacitor } from '@capacitor/core';
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const hasSupabase = Boolean(url && anon);
export const supabase = hasSupabase ? createClient(url!, anon!, {
  auth: {
    // Native Android returns through a custom URL scheme; App.tsx exchanges the PKCE code.
    // The browser client keeps automatic URL detection for normal web magic-link sign-in.
    flowType: 'pkce',
    detectSessionInUrl: !Capacitor.isNativePlatform(),
  },
}) : null;