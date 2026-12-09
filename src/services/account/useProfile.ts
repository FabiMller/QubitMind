import { useCallback, useMemo } from 'react';
import { useRepository, useRepoQuery } from '../repository/RepositoryProvider';
import type { UserProfile } from '../../types/models';
import { updateDisplayName, useSession } from './session';

const PROFILE_KEY = 'account.profile';

/**
 * Account-Informationen, Space-übergreifend.
 * - Mit Supabase: echte Kontodaten. Name = user_metadata.display_name (in der App änderbar),
 *   E-Mail und Erstellungsdatum aus dem Supabase-Konto (E-Mail nur im Supabase-Dashboard änderbar).
 * - Lokaler Modus (ohne Supabase): Profil in den lokalen Meta-Daten.
 */
export function useProfile() {
  const { repo, invalidate } = useRepository();
  const session = useSession();
  const cloud = session.userId !== null;

  const { data: local, loading } = useRepoQuery(
    async (r) => {
      if (cloud) return null;
      const stored = await r.getMeta<UserProfile>(PROFILE_KEY);
      if (stored) return stored;
      const created: UserProfile = { display_name: '', email: '', created_at: new Date().toISOString() };
      await r.setMeta(PROFILE_KEY, created);
      return created;
    },
    [cloud],
  );

  const cloudProfile = useMemo<UserProfile | undefined>(
    () => (cloud ? { display_name: session.displayName, email: session.email ?? '', created_at: session.createdAt ?? '' } : undefined),
    [cloud, session.displayName, session.email, session.createdAt],
  );
  const profile = cloud ? cloudProfile : (local ?? undefined);

  const save = useCallback(
    async (patch: Partial<Pick<UserProfile, 'display_name' | 'email'>>) => {
      if (cloud) {
        if (patch.display_name !== undefined) await updateDisplayName(patch.display_name);
        return;
      }
      const current = (await repo.getMeta<UserProfile>(PROFILE_KEY)) ?? {
        display_name: '',
        email: '',
        created_at: new Date().toISOString(),
      };
      await repo.setMeta(PROFILE_KEY, { ...current, ...patch });
      invalidate();
    },
    [cloud, repo, invalidate],
  );

  return {
    profile,
    loading: cloud ? false : loading,
    save,
    /** Mit Supabase angemeldet – E-Mail kommt dann aus dem Konto und ist in der App nicht änderbar */
    signedIn: cloud,
    /** Angezeigter Name – Fallback: Teil der E-Mail vor dem @ bzw. „Lokales Konto“ */
    displayName: profile?.display_name.trim() || (cloud ? (session.email ?? '').split('@')[0] || 'Konto' : 'Lokales Konto'),
  };
}
