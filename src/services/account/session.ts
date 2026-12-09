import { useSyncExternalStore } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../supabase/client';
import { flushBeforeSignOut } from '../sync/syncEngine';

/**
 * Anmeldestatus (Space-übergreifend).
 *
 * Mit Supabase (VITE_SUPABASE_URL/-ANON_KEY gesetzt): Anmeldung per E-Mail + Passwort.
 * Es gibt bewusst keine Registrierung – Konten werden im Supabase-Dashboard angelegt,
 * und dort ist „Allow new users to sign up“ ausgeschaltet.
 *
 * Ohne Supabase: lokaler Modus wie in Phase 1 („Abmelden“ sperrt nur diesen Browser).
 */
export type SessionStatus = 'loading' | 'signed-in' | 'signed-out';
export interface SessionState {
  status: SessionStatus;
  /** E-Mail des angemeldeten Kontos (nur mit Supabase; änderbar nur im Supabase-Dashboard) */
  email: string | null;
  userId: string | null;
  /** Anzeigename aus den Supabase-Benutzerdaten (user_metadata.display_name) */
  displayName: string;
  /** Konto erstellt am (Supabase) */
  createdAt: string | null;
}

const SIGNED_OUT = { email: null, userId: null, displayName: '', createdAt: null } as const;

function fromUser(user: User): SessionState {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const name = [meta.display_name, meta.full_name, meta.name].find((v) => typeof v === 'string' && v.trim());
  return {
    status: 'signed-in',
    email: user.email ?? null,
    userId: user.id,
    displayName: typeof name === 'string' ? name.trim() : '',
    createdAt: user.created_at ?? null,
  };
}

const LOCAL_KEY = 'qubitmind:session';
const listeners = new Set<() => void>();
let state: SessionState = supabase
  ? { status: 'loading', ...SIGNED_OUT }
  : { status: localStorage.getItem(LOCAL_KEY) === 'signed-out' ? 'signed-out' : 'signed-in', ...SIGNED_OUT };

function set(next: SessionState) {
  state = next;
  listeners.forEach((l) => l());
}

if (supabase) {
  // Feuert sofort mit INITIAL_SESSION (gespeicherte Sitzung) und danach bei jeder Änderung,
  // auch wenn in einem anderen Tab an- oder abgemeldet wird.
  supabase.auth.onAuthStateChange((event, session) => {
    set(session ? fromUser(session.user) : { status: 'signed-out', ...SIGNED_OUT });
    // Gespeicherte Sitzung kann veraltet sein (z. B. Name im Dashboard geändert) → frisch vom Server holen.
    // Nicht direkt im Callback await-en (Supabase-Empfehlung), daher setTimeout.
    if (event === 'INITIAL_SESSION' && session) setTimeout(() => void refreshUser(), 0);
  });

  // Beim Zurückkehren in den Tab Benutzerdaten auffrischen (höchstens einmal pro Minute)
  let lastRefresh = 0;
  window.addEventListener('focus', () => {
    if (state.userId && Date.now() - lastRefresh > 60_000) {
      lastRefresh = Date.now();
      void refreshUser();
    }
  });
}

/** Benutzerdaten (Name, E-Mail) vom Supabase-Server laden */
async function refreshUser() {
  if (!supabase) return;
  const { data, error } = await supabase.auth.getUser();
  if (data.user) return set(fromUser(data.user));
  // Konto im Dashboard gelöscht oder gesperrt → lokal abmelden
  if (error && (error.status === 401 || error.status === 403 || /not exist|not found/i.test(error.message))) {
    await supabase.auth.signOut({ scope: 'local' });
  }
}

/** Anzeigenamen im Supabase-Konto speichern */
export async function updateDisplayName(name: string): Promise<void> {
  if (!supabase) throw new Error('Nicht mit Supabase verbunden.');
  const { data, error } = await supabase.auth.updateUser({ data: { display_name: name.trim() } });
  if (error) throw new Error('Name konnte nicht gespeichert werden.');
  if (data.user) set(fromUser(data.user));
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (supabase) return () => listeners.delete(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== LOCAL_KEY) return;
    set({ ...state, status: e.newValue === 'signed-out' ? 'signed-out' : 'signed-in' });
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

/** Anmelden. Wirft einen Fehler mit deutscher Meldung, wenn es nicht klappt. */
export async function signIn(email?: string, password?: string): Promise<void> {
  if (!supabase) {
    localStorage.removeItem(LOCAL_KEY);
    return set({ ...state, status: 'signed-in' });
  }
  const { error } = await supabase.auth.signInWithPassword({ email: email?.trim() ?? '', password: password ?? '' });
  if (error) throw new Error(signInMessage(error.message));
}

export async function signOut(): Promise<void> {
  if (!supabase) {
    localStorage.setItem(LOCAL_KEY, 'signed-out');
    return set({ ...state, status: 'signed-out' });
  }
  await flushBeforeSignOut();
  await supabase.auth.signOut();
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, () => state);
}

function signInMessage(raw: string): string {
  const m = raw.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-Mail oder Passwort ist falsch.';
  if (m.includes('email not confirmed')) return 'Dieses Konto ist noch nicht bestätigt.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Zu viele Versuche. Bitte warte kurz.';
  if (m.includes('fetch') || m.includes('network')) return 'Keine Verbindung zum Server.';
  return 'Anmeldung fehlgeschlagen.';
}
