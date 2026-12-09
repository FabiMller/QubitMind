import { useCallback, useMemo } from 'react';
import type { UserProfile } from '../../types/models';
import { updateDisplayName, useSession } from './session';

/**
 * Account-Informationen des angemeldeten Supabase-Kontos (Space-übergreifend).
 * Name = user_metadata.display_name (in der App änderbar),
 * E-Mail und Erstellungsdatum aus dem Konto (E-Mail nur im Supabase-Dashboard änderbar).
 */
export function useProfile() {
  const session = useSession();

  const profile = useMemo<UserProfile | undefined>(
    () =>
      session.userId
        ? { display_name: session.displayName, email: session.email ?? '', created_at: session.createdAt ?? '' }
        : undefined,
    [session.userId, session.displayName, session.email, session.createdAt],
  );

  const save = useCallback(async (patch: Partial<Pick<UserProfile, 'display_name'>>) => {
    if (patch.display_name !== undefined) await updateDisplayName(patch.display_name);
  }, []);

  return {
    profile,
    save,
    /** Angezeigter Name – Fallback: Teil der E-Mail vor dem @ */
    displayName: profile?.display_name.trim() || (session.email ?? '').split('@')[0] || 'Konto',
  };
}
