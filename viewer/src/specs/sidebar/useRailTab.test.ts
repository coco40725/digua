import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import type { LeftTab } from '../../composables/useLayoutPrefs';
import { useRailTab } from '../../composables/useRailTab';

function createRail(mode: 'review' | 'architecture' = 'architecture') {
  const schemaOpen = ref(false);
  const checksOpen = ref(false);
  const leftTab = ref<LeftTab>('files');
  const listCollapsed = ref(false);
  const rail = useRailTab({
    mode: ref(mode),
    schemaOpen,
    schemaFocus: ref(undefined),
    checksOpen,
    leftTab,
    listCollapsed,
    openSchema: () => { schemaOpen.value = true; },
    closeSchema: () => { schemaOpen.value = false; },
    openChecks: () => { schemaOpen.value = false; checksOpen.value = true; },
    closeChecks: () => { checksOpen.value = false; },
  });

  return { ...rail, schemaOpen, checksOpen, leftTab, listCollapsed };
}

describe('功能：側欄和說明', () => {
  describe('規則：打開資料庫或檢核時，側欄換成那一格；關掉就回到原本的分頁', () => {
    it('原本在「檔案」，打開資料庫再關掉，回到「檔案」', () => {
      const rail = createRail();

      rail.openRailTab('schema');
      expect(rail.railTab.value).toBe('schema');
      rail.schemaOpen.value = false;
      expect(rail.railTab.value).toBe('files');
    });

    it('從檢核點資料庫，檢核關掉；再點「路徑」，資料庫也關掉', () => {
      const rail = createRail();

      rail.openRailTab('checks');
      rail.openRailTab('schema');
      expect(rail.checksOpen.value).toBe(false);
      rail.openRailTab('paths');
      expect(rail.railTab.value).toBe('paths');
      expect(rail.schemaOpen.value).toBe(false);
    });
  });

  describe('規則：MR 審核沒有檢核，側欄不會停在檢核那一格', () => {
    it('在 MR 審核，就算檢核開著，側欄還是「檔案」', () => {
      const rail = createRail('review');

      rail.checksOpen.value = true;
      expect(rail.railTab.value).toBe('files');
    });
  });

  describe('規則：側欄收起來時點一下圖示就打開，分頁不變', () => {
    it('側欄收著，點「檔案」就展開，還是「檔案」', () => {
      const rail = createRail();

      rail.listCollapsed.value = true;
      rail.openRailTab('files');
      expect(rail.listCollapsed.value).toBe(false);
      expect(rail.railTab.value).toBe('files');
    });
  });
});
