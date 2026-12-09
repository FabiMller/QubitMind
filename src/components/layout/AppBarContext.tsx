import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export interface AppBarConfig {
  /** Titel in der mobilen App-Bar */
  title?: string;
  /** Ziel des Zurück-Buttons – ohne Wert wird das Logo gezeigt */
  back?: string | null;
}

const Ctx = createContext<{ config: AppBarConfig; setConfig: (c: AppBarConfig) => void } | null>(null);

export function AppBarProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppBarConfig>({});
  return <Ctx.Provider value={{ config, setConfig }}>{children}</Ctx.Provider>;
}

export function useAppBarConfig(): AppBarConfig {
  return useContext(Ctx)?.config ?? {};
}

/** Seiten melden Titel und Zurück-Ziel für die mobile App-Bar */
export function useAppBar(title: string | undefined, back?: string | null) {
  const ctx = useContext(Ctx);
  const setConfig = ctx?.setConfig;
  useEffect(() => {
    setConfig?.({ title, back });
  }, [setConfig, title, back]);
}
