import { createI18n } from 'vue-i18n';
import { currentLocale } from './i18n/locale';
import { MESSAGES } from './i18n/messages';

export const i18n = createI18n({ legacy: false, locale: currentLocale, fallbackLocale: 'en', messages: MESSAGES, missingWarn: false, fallbackWarn: false });
