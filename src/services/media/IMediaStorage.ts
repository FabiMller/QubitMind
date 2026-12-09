/**
 * Abstraktion für binäre Medien (Bilder). Phase 1: IndexedDB,
 * Phase 2: Supabase Storage Bucket.
 */
export interface IMediaStorage {
  readonly kind: 'indexeddb' | 'supabase-bucket';
  /** Speichert einen Blob und gibt die media_id zurück */
  put(blob: Blob, id?: string): Promise<string>;
  get(id: string): Promise<Blob | null>;
  delete(id: string): Promise<void>;
}
