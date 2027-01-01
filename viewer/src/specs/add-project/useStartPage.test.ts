import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { closeStartPages, mountStartPage, stubStartServer, SHOP } from '../../test/start-page-fixtures';

describe('功能：加入專案', () => {
  afterEach(closeStartPages);

  describe('規則：打開起始頁，先選好最近用過的專案', () => {
    it('最近用過 shop，再來是 billing：選好 shop，並列出它的 branch', async () => {
      stubStartServer(['{"state":"idle"}']);

      const page = mountStartPage();

      await flushPromises();

      expect(page.state.project.value).toEqual(SHOP);
      expect(page.state.listing.value?.branches).toEqual(['main', 'login']);
    });

    it('還沒有專案：不選，也不顯示錯誤', async () => {
      stubStartServer(['{"state":"idle"}'], []);

      const page = mountStartPage();

      await flushPromises();

      expect(page.state.project.value).toBeUndefined();
      expect(page.state.projectError.value).toBe('');
    });
  });
});
