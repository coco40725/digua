import { vi } from 'vitest';
import { LOCALE_STORAGE_KEY, type Locale } from '../lib/i18n/locale';

export async function importInLocale<Module>(locale: Locale, load: () => Promise<Module>): Promise<Module> {
  const previous = localStorage.getItem(LOCALE_STORAGE_KEY);

  localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  vi.resetModules();

  try {
    return await load();
  } finally {
    localStorage.setItem(LOCALE_STORAGE_KEY, previous ?? 'zh-TW');
  }
}
