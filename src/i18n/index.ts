import { getLocales } from 'expo-localization';
import { I18nManager } from 'react-native';

import { ar } from './ar';
import { en, type StringKey } from './en';

export type Lang = 'en' | 'ar';
export type LangSetting = 'system' | Lang;

let current: Lang = 'en';

export function deviceLang(): Lang {
  try {
    return getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

export function resolveLang(setting: LangSetting): Lang {
  return setting === 'system' ? deviceLang() : setting;
}

export function setLang(lang: Lang) {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

/** Applies RTL for Arabic. Returns true when a restart is required for the direction change to take effect. */
export function applyDirection(lang: Lang): boolean {
  const rtl = lang === 'ar';
  I18nManager.allowRTL(rtl);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.forceRTL(rtl);
    return true;
  }
  return false;
}

export function t(key: StringKey, params?: Record<string, string | number>): string {
  let s: string = (current === 'ar' ? ar[key] : undefined) ?? en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Translates a dynamic key, e.g. `tk('color', 'navy')` → "Navy". */
export function tk(prefix: string, id: string | null | undefined): string {
  if (!id) return '';
  const key = `${prefix}.${id}` as StringKey;
  return key in en ? t(key) : id;
}

export type { StringKey };
