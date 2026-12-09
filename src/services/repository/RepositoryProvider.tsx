import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { IDataRepository } from './IDataRepository';
import type { IMediaStorage } from '../media/IMediaStorage';
import { LocalStorageRepository } from './LocalStorageRepository';
import { SyncedMediaStorage } from '../media/SyncedMediaStorage';
import { onPulled } from '../sync/syncEngine';
import { REPO_KEYS } from './LocalStorageRepository';

interface RepositoryContextValue {
  repo: IDataRepository;
  media: IMediaStorage;
  /** Wird nach jeder Mutation erhöht – Queries laden dann neu */
  version: number;
  invalidate: () => void;
}

const RepositoryContext = createContext<RepositoryContextValue | null>(null);

interface Props {
  children: ReactNode;
  /** Für Tests / Phase 2 injizierbar */
  repository?: IDataRepository;
  mediaStorage?: IMediaStorage;
}

export function RepositoryProvider({ children, repository, mediaStorage }: Props) {
  const repoRef = useRef<IDataRepository>(repository ?? new LocalStorageRepository());
  const mediaRef = useRef<IMediaStorage>(mediaStorage ?? new SyncedMediaStorage());
  const [version, setVersion] = useState(0);

  const invalidate = useCallback(() => setVersion((v) => v + 1), []);

  // Nach dem Abholen aus der Cloud: Karteikarten-Daten neu einlesen und Abfragen neu laden
  useEffect(() => {
    const repoKeys = Object.values(REPO_KEYS) as string[];
    return onPulled((keys) => {
      if (!repoKeys.some((k) => keys.has(k))) return;
      repoRef.current.reload?.();
      invalidate();
    });
  }, [invalidate]);

  const value = useMemo(
    () => ({ repo: repoRef.current, media: mediaRef.current, version, invalidate }),
    [version, invalidate],
  );

  return <RepositoryContext.Provider value={value}>{children}</RepositoryContext.Provider>;
}

export function useRepository(): RepositoryContextValue {
  const ctx = useContext(RepositoryContext);
  if (!ctx) throw new Error('useRepository muss innerhalb von <RepositoryProvider> verwendet werden');
  return ctx;
}

export interface QueryState<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
}

/**
 * Führt eine Repository-Abfrage aus und lädt automatisch neu, sobald
 * `invalidate()` aufgerufen wurde oder sich `deps` ändern.
 */
export function useRepoQuery<T>(query: (repo: IDataRepository) => Promise<T>, deps: unknown[] = []): QueryState<T> {
  const { repo, version } = useRepository();
  const [state, setState] = useState<QueryState<T>>({ data: undefined, loading: true, error: null });
  const queryRef = useRef(query);
  queryRef.current = query;

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true }));
    queryRef
      .current(repo)
      .then((data) => active && setState({ data, loading: false, error: null }))
      .catch((error: Error) => active && setState({ data: undefined, loading: false, error }));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, version, ...deps]);

  return state;
}
