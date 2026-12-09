import { getSession, onSessionChange, updateUserMeta } from '../account/session';

/**
 * Einstellungen geräteübergreifend: Die folgenden LocalStorage-Werte werden zusätzlich im
 * Supabase-Konto gespeichert (user_metadata.prefs). Kein eigenes Tabellen-Schema nötig.
 *
 * Abgleich gegen den zuletzt gemeinsamen Stand (Basis):
 * - lokal geändert → nur die geänderten Werte hochladen (Rest vom Server bleibt)
 * - nur auf dem Server geändert (anderes Gerät) → lokal übernehmen
 * - erstes Mal auf diesem Gerät → Server-Stand übernehmen; gibt es noch keinen, lokalen hochladen
 *
 * Neue Einstellung synchronisieren: Schlüssel unten ergänzen und nach dem Speichern `prefChanged()` aufrufen.
 */
export const SYNCED_PREF_KEYS = [
  'qubitmind:hidden-spaces',
  'qubitmind:sidebar-hover-expand',
  'qubitmind:v1:todos:sort',
  'qubitmind:v1:moods:range',
  'qubitmind:v1:timebox:showTodos',
] as const;

type Prefs = Record<string, string | null>;
const BASE_KEY = 'qubitmind:prefs:base';

function collect(): Prefs {
  const out: Prefs = {};
  for (const k of SYNCED_PREF_KEYS) out[k] = localStorage.getItem(k);
  return out;
}

function pick(p: Prefs | null | undefined): Prefs {
  const out: Prefs = {};
  for (const k of SYNCED_PREF_KEYS) out[k] = p?.[k] ?? null;
  return out;
}

const same = (a: Prefs, b: Prefs) => SYNCED_PREF_KEYS.every((k) => (a[k] ?? null) === (b[k] ?? null));

function readBase(user: string): Prefs | null {
  try {
    const v = JSON.parse(localStorage.getItem(BASE_KEY) ?? 'null') as { user: string; values: Prefs } | null;
    return v && v.user === user ? pick(v.values) : null;
  } catch {
    return null;
  }
}

const writeBase = (user: string, values: Prefs) => localStorage.setItem(BASE_KEY, JSON.stringify({ user, values }));

/** Werte lokal setzen und die Stores benachrichtigen (sie hören auf „storage“-Events) */
function apply(values: Prefs) {
  for (const k of SYNCED_PREF_KEYS) {
    const v = values[k] ?? null;
    if (localStorage.getItem(k) === v) continue;
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
    window.dispatchEvent(new StorageEvent('storage', { key: k, newValue: v }));
  }
}

let running = false;
let again = false;

async function reconcile() {
  if (running) {
    again = true;
    return;
  }
  const { userId, prefs } = getSession();
  if (!userId) return;
  running = true;
  try {
    const local = collect();
    const remote = prefs ? pick(prefs) : null;
    const base = readBase(userId);

    if (!base) {
      if (remote) {
        apply(remote);
        writeBase(userId, remote);
      } else {
        await updateUserMeta({ prefs: local });
        writeBase(userId, local);
      }
      return;
    }

    if (!same(local, base)) {
      // Nur die lokal geänderten Werte überschreiben den Server-Stand
      const merged = { ...(remote ?? base) };
      for (const k of SYNCED_PREF_KEYS) if ((local[k] ?? null) !== (base[k] ?? null)) merged[k] = local[k];
      await updateUserMeta({ prefs: merged });
      apply(merged);
      writeBase(userId, merged);
    } else if (remote && !same(remote, base)) {
      apply(remote);
      writeBase(userId, remote);
    }
  } catch {
    // Offline o. Ä.: Basis bleibt, beim nächsten Anlass (online, Fokus, Änderung) erneut
  } finally {
    running = false;
    if (again) {
      again = false;
      void reconcile();
    }
  }
}

let timer: number | undefined;
/** Nach dem lokalen Speichern einer synchronisierten Einstellung aufrufen */
export function prefChanged() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void reconcile(), 700);
}

// Bei Anmeldung und bei neuen Benutzerdaten vom Server (Fokus, anderes Gerät) abgleichen
let lastPrefs: unknown;
let lastUser: string | null = null;
onSessionChange(() => {
  const { userId, prefs } = getSession();
  if (userId === lastUser && prefs === lastPrefs) return;
  lastUser = userId;
  lastPrefs = prefs;
  void reconcile();
});
window.addEventListener('online', () => void reconcile());
