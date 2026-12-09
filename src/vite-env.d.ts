/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Versionskennung des Builds (Commit · Zeit), gesetzt in vite.config.ts */
declare const __APP_BUILD__: string;
