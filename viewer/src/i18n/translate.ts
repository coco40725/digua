import {
  compile,
  createCoreContext,
  fallbackWithLocaleChain,
  registerLocaleFallbacker,
  registerMessageCompiler,
  registerMessageResolver,
  resolveValue,
  translate as translateMessage,
  type NamedValue,
} from '@intlify/core-base';
import { currentLocale } from './locale';
import { MESSAGES, type MessageKey } from './messages';

registerMessageCompiler(compile);
registerMessageResolver(resolveValue);
registerLocaleFallbacker(fallbackWithLocaleChain);

const context = createCoreContext({ locale: currentLocale, fallbackLocale: 'en', messages: MESSAGES, missingWarn: false, fallbackWarn: false });

export function translate(key: MessageKey, named: NamedValue = {}): string {
  return String(translateMessage(context, key, named));
}

export function translatePlural(key: MessageKey, count: number, named: NamedValue = {}): string {
  return String(translateMessage(context, key, { count, n: count, ...named }, count));
}
