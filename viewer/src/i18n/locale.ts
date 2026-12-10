export type Locale = 'en' | 'zh-TW';

export const LOCALES: readonly Locale[] = ['en', 'zh-TW'];

export const LOCALE_STORAGE_KEY = 'digua.locale';

const isLocale = (value: string | null): value is Locale => value !== null && (LOCALES as readonly string[]).includes(value);

export function resolveLocale(stored: string | null, languages: readonly string[]): Locale {
  if (isLocale(stored)) {
    return stored;
  }

  return languages.some((language) => language.toLowerCase().startsWith('zh')) ? 'zh-TW' : 'en';
}

function readStoredLocale(): string | null {
  try {
    return globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

export const currentLocale: Locale = resolveLocale(readStoredLocale(), globalThis.navigator?.languages ?? []);

export function writeLocaleCookie(locale: Locale): void {
  if (globalThis.document !== undefined) {
    globalThis.document.cookie = `${LOCALE_STORAGE_KEY}=${locale}; path=/; SameSite=Strict`;
  }
}

export function saveLocale(locale: Locale): void {
  globalThis.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
  writeLocaleCookie(locale);
}
