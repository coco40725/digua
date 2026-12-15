import { describe, expect, it } from 'vitest';
import { isSearchMatch } from './search-match';

describe('isSearchMatch', () => {
  it('字串裡直接有就算，不分大小寫，分隔符號可以省略', () => {
    expect(isSearchMatch('useLocalStorage', 'localstorage')).toBe(true);
    expect(isSearchMatch('local_storage.ts', 'localstorage')).toBe(true);
  });

  it('單字開頭依序拼起來也算，中間可以跳過單字', () => {
    expect(isSearchMatch('localUnsavedStorage.ts', 'localstorage')).toBe(true);
    expect(isSearchMatch('FormLocalUnsavedStorage.read', 'locstor')).toBe(true);
  });

  it('每段至少兩個字，單字母拼湊的不算', () => {
    expect(isSearchMatch('STORE_ANSWERS.get', 'storage')).toBe(false);
    expect(isSearchMatch('calendar.ts', 'localstorage')).toBe(false);
  });

  it('空白隔開的每個字都要對到，順序不拘', () => {
    expect(isSearchMatch('localUnsavedStorage.ts', 'storage local')).toBe(true);
    expect(isSearchMatch('localUnsavedStorage.ts', 'storage session')).toBe(false);
  });
});
