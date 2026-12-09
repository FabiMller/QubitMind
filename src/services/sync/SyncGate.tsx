import { useEffect, useState, type ReactNode } from 'react';
import { Logo } from '../../components/layout/Logo';
import { isFirstSync, startSync, stopSync } from './syncEngine';

/**
 * Startet die Cloud-Synchronisierung für das angemeldete Konto (ohne Supabase: nichts).
 * Bei der ersten Anmeldung in diesem Browser wird gewartet, bis die Daten geladen sind,
 * sonst erscheint die App sofort mit den lokalen Daten und gleicht im Hintergrund ab.
 */
export function SyncGate({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [readyFor, setReadyFor] = useState<string | null>(() => (userId && !isFirstSync(userId) ? userId : null));

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const first = isFirstSync(userId);
    void startSync(userId).finally(() => active && setReadyFor(userId));
    if (!first) setReadyFor(userId);
    return () => {
      active = false;
      stopSync();
    };
  }, [userId]);

  if (userId && readyFor !== userId) {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 text-muted">
        <Logo size={40} className="animate-pulse text-ink" />
        <p className="text-[0.875rem]">Deine Daten werden geladen …</p>
      </main>
    );
  }
  return <>{children}</>;
}
