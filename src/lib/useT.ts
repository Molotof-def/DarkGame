import { useContext } from 'react';
import { translate, type DictKey, type Lang } from './i18n';
import { SettingsContext } from './settings';

export function useT() {
  const ctx = useContext(SettingsContext);
  const lang: Lang = ctx?.settings.lang ?? 'ru';
  const t = Object.assign((key: DictKey) => translate(key, lang), { lang });
  return t;
}

export function useLang(): Lang {
  const ctx = useContext(SettingsContext);
  return ctx?.settings.lang ?? 'ru';
}
