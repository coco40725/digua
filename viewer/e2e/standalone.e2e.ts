import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runDigua } from './support/cli';
import { expect, test } from './support/fixtures';
import { createShopRepository } from './support/git';
import { fixtureRoot } from './support/paths';

test.describe('功能：打開報告', () => {
  test.describe('規則：`report.html` 不開伺服器，直接用瀏覽器打開也能看，只是沒有終端機', () => {
    test('直接打開檔案，看得到 MR 審核和系統架構，沒有終端機面板和按鈕', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);
      const out = path.join(workspace.root, 'out');

      runDigua(['analyze', '--repo', repository, '--base', 'main', '--head', 'feature/order-audit', '--typescript-extractor', path.join(fixtureRoot, 'replay-extractor.cjs'), '--out', out], workspace.env);
      await page.goto(pathToFileURL(path.join(out, 'report.html')).href);
      await expect(page.locator('.canvas-header .caption')).toHaveText('/orders/:id/edit 會走到 6 個改動，寫入 3 張表');
      await expect(page.getByRole('tab', { name: '系統架構' })).toBeVisible();
      await expect(page.getByRole('region', { name: '終端機面板' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: '終端機', exact: true })).toHaveCount(0);
    });
  });
});
