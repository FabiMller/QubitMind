import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase-Client (einmal pro App).
 * Zugangsdaten kommen beim Build aus VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
 * (lokal: .env.local, siehe .env.example; beim Hosting: Build-Variablen).
 * Fehlen sie, ist `supabase` null: Die App zeigt nur den Login mit einem Hinweis, Anmelden ist nicht möglich.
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

/** Welche Build-Variablen fehlen (für die Fehlermeldung auf der Login-Seite) */
export const missingSupabaseEnv = [
  !url && 'VITE_SUPABASE_URL',
  !anonKey && 'VITE_SUPABASE_ANON_KEY',
].filter(Boolean) as string[];
