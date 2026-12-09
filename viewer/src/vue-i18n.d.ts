import type { MessageSchema } from './lib/i18n/messages';

declare module 'vue-i18n' {
  export interface DefineLocaleMessage extends MessageSchema {}
}
