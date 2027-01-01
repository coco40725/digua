import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeStartPages, mountStartPage, stubStartServer, SHOP, BILLING } from '../../test/start-page-fixtures';

const IDLE = '{"state":"idle"}';
const RUNNING = '{"state":"running","title":"main → login","stage":"extract_head"}';
const FINISHED = '{"state":"finished","title":"main → login","reused":false}';
const JOB = { repository: SHOP.path, base: 'main', head: 'login', merge_request: null, title: 'main → login' };

describe('功能：執行和取消分析', () => {
  afterEach(closeStartPages);

  describe('規則：分析還在跑時，不能換專案、加專案、貼 MR 連結或再開一個分析', () => {
    it('分析跑到一半做這四件事，都沒有送出請求，選的還是原本的專案', async () => {
      const requests = stubStartServer([RUNNING]);
      const page = mountStartPage();

      await flushPromises();
      requests.length = 0;
      await page.selectProject(BILLING);
      await page.addProject('/work/billing');
      await page.loadLinkTarget('https://gitlab.example.com/shop/api/-/merge_requests/7');
      await page.startAnalysis(JOB);

      expect(requests).toEqual([]);
      expect(page.state.project.value).toEqual(SHOP);
    });

    it('沒有分析在跑時，換專案和開始分析都會送出', async () => {
      const requests = stubStartServer([IDLE]);
      const page = mountStartPage();

      await flushPromises();
      requests.length = 0;
      await page.selectProject(BILLING);
      await page.startAnalysis(JOB);

      expect(requests).toContain('POST /api/changes');
      expect(requests).toContain('POST /api/analysis');
      expect(page.state.project.value).toEqual(BILLING);
    });
  });

  describe('規則：分析還在跑時重新整理，會接著顯示進度，做完就打開報告', () => {
    it('重新整理時正在讀程式，畫面顯示這一步；做完後打開報告一次', async () => {
      vi.useFakeTimers();
      stubStartServer([RUNNING, RUNNING, FINISHED]);

      const openReport = vi.fn();
      const page = mountStartPage(openReport);

      await flushPromises();
      expect(page.state.analysis.value).toMatchObject({ state: 'running', stage: 'extract_head' });
      expect(openReport).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1000);
      expect(openReport).toHaveBeenCalledTimes(1);
    });

    it('上一次分析早就做完了，重新整理會留在起始頁', async () => {
      stubStartServer([FINISHED]);

      const openReport = vi.fn();

      mountStartPage(openReport);
      await flushPromises();

      expect(openReport).not.toHaveBeenCalled();
    });
  });
});
