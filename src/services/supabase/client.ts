import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase-Client (einmal pro App).
 * Zugangsdaten kommen aus .env.local (siehe .env.example). Fehlen sie, ist `supabase` null
 * und die App läuft wie bisher rein lokal (Anmelden ohne Passwort).
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      })
    : null;

export const isSupabaseConfigured = supabase !== null;
