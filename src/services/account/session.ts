import { useSyncExternalStore } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../supabase/client';
import { flushBeforeSignOut } from '../sync/syncEngine';

/**
 * Anmeldestatus (Space-übergreifend).
 *
 * Ausschließlich über Supabase Auth (E-Mail + Passwort). Es gibt bewusst keine Registrierung –
 * Konten werden im Supabase-Dashboard angelegt, dort ist „Allow new users to sign up“ ausgeschaltet.
 * Ohne Supabase-Zugangsdaten im Build bleibt man abgemeldet (es gibt keinen lokalen Modus).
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
  /** Profilbild: media_id im Bucket „media“ (user_metadata.avatar_id) */
  avatarId: string | null;
  /** Synchronisierte Einstellungen (user_metadata.prefs) – siehe services/settings/cloudPrefs.ts */
  prefs: Record<string, string | null> | null;
}

const SIGNED_OUT = { email: null, userId: null, displayName: '', createdAt: null, avatarId: null, prefs: null } as const;

function fromUser(user: User): SessionState {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const name = [meta.display_name, meta.full_name, meta.name].find((v) => typeof v === 'string' && v.trim());
  return {
    status: 'signed-in',
    email: user.email ?? null,
    userId: user.id,
    displayName: typeof name === 'string' ? name.trim() : '',
    createdAt: user.created_at ?? null,
    avatarId: typeof meta.avatar_id === 'string' && meta.avatar_id ? meta.avatar_id : null,
    prefs: meta.prefs && typeof meta.prefs === 'object' ? (meta.prefs as Record<string, string | null>) : null,
  };
}

const listeners = new Set<() => void>();
let state: SessionState = { status: supabase ? 'loading' : 'signed-out', ...SIGNED_OUT };

// Überbleibsel des früheren lokalen Modus entfernen
localStorage.removeItem('qubitmind:session');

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

/** Felder in user_metadata des Supabase-Kontos speichern (andere Felder bleiben erhalten) */
export async function updateUserMeta(patch: Record<string, unknown>, failMessage = 'Speichern fehlgeschlagen.'): Promise<void> {
  if (!supabase) throw new Error('Nicht mit Supabase verbunden.');
  const { data, error } = await supabase.auth.updateUser({ data: patch });
  if (error) throw new Error(failMessage);
  if (data.user) set(fromUser(data.user));
}

/** Anzeigenamen im Supabase-Konto speichern */
export function updateDisplayName(name: string): Promise<void> {
  return updateUserMeta({ display_name: name.trim() }, 'Name konnte nicht gespeichert werden.');
}

/** Aktueller Zustand (außerhalb von React) */
export function getSession(): SessionState {
  return state;
}

/** Änderungen des Zustands abonnieren (außerhalb von React) */
export function onSessionChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Anmelden. Wirft einen Fehler mit deutscher Meldung, wenn es nicht klappt. */
export async function signIn(email?: string, password?: string): Promise<void> {
  if (!supabase) throw new Error('Die App ist nicht mit dem Server verbunden.');
  const { error } = await supabase.auth.signInWithPassword({ email: email?.trim() ?? '', password: password ?? '' });
  if (error) throw new Error(signInMessage(error.message));
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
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
