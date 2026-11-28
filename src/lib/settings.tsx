import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Lang } from './i18n';

export interface Settings {
  lang: Lang;
  sound: boolean;
  music: boolean;
  animations: boolean;
  reducedMotion: boolean;
  notifications: boolean;
}

const DEFAULTS: Settings = {
  lang: 'ru',
  sound: true,
  music: false,
  animations: true,
  reducedMotion: false,
  notifications: true,
};

const KEY = 'darkgames_settings';

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return DEFAULTS;
  }
}

function save(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export interface SettingsCtx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}

export const SettingsContext = createContext<SettingsCtx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => load());

  useEffect(() => { save(settings); }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.reducedMotion) root.classList.add('reduce-motion');
    else root.classList.remove('reduce-motion');
  }, [settings.reducedMotion]);

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsCtx {
  const c = useContext(SettingsContext);
  if (!c) throw new Error('useSettings must be used within SettingsProvider');
  return c;
}

export function readSettings(): Settings {
  return load();
}
