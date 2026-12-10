import en from './en/index';
import zhTW from './zh-TW/index';
import type { Locale } from './locale';

export type MessageSchema = typeof en;

type Leaves<Tree, Prefix extends string = ''> = {
  [Key in keyof Tree & string]: Tree[Key] extends string ? `${Prefix}${Key}` : Leaves<Tree[Key], `${Prefix}${Key}.`>;
}[keyof Tree & string];

export type MessageKey = Leaves<MessageSchema>;

export const MESSAGES: Record<Locale, MessageSchema> = { en, 'zh-TW': zhTW };
