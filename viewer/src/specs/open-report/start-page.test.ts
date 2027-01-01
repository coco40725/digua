import { describe, expect, it } from 'vitest';
import { selectServedView, parseServeSession } from '../../start/start-page';

describe('功能：打開報告', () => {
  describe('規則：用 `--report` 指定報告時，永遠顯示那份報告，沒有起始頁', () => {
    it('網址打 `/start`，看到的還是報告', () => {
      const session = parseServeSession('{"start_page":false}');

      expect(selectServedView(session, '/start')).toBe('viewer');
    });
  });

  describe('規則：沒指定報告時先看到起始頁，選了報告才看報告，`/start` 永遠回起始頁', () => {
    it('還沒開報告就顯示起始頁；開了之後打 `/start` 也回得去', () => {
      const empty = parseServeSession('{"start_page":true,"report":null}');
      const opened = parseServeSession('{"start_page":true,"report":{"title":"#12 Add login","project":"shop"}}');

      expect(selectServedView(empty, '/')).toBe('start');
      expect(selectServedView(opened, '/')).toBe('viewer');
      expect(selectServedView(opened, '/start')).toBe('start');
      expect(selectServedView(opened, '/start/')).toBe('start');
      expect(opened.reportTitle).toBe('#12 Add login');
      expect(opened.projectName).toBe('shop');
    });
  });

  describe('規則：報告知道自己是哪個 branch 比哪個 branch，寫的時候拿掉 `origin/`', () => {
    it('`origin/develop` 寫成 develop；舊版沒提供就空著', () => {
      const branches = parseServeSession('{"start_page":true,"report":{"title":"系統架構：origin/develop","project":"ims","base":"origin/develop","head":"origin/develop"}}');
      const older = parseServeSession('{"start_page":true,"report":{"title":"#12 Add login","project":"shop"}}');

      expect(branches.headBranch).toBe('develop');
      expect(branches.baseBranch).toBe('develop');
      expect(older.headBranch).toBeNull();
    });
  });
});
