import { runDigua } from './support/cli';
import { expect, test } from './support/fixtures';

test.describe('跟 agent 一起審', () => {
  test('agent 用 digua note 釘的筆記，畫面不用重新整理就看得到', async ({ page, demo, workspace }) => {
    await page.goto(demo.server.url);
    await expect(page.locator('.canvas-header .caption')).toContainText('/orders/:id/edit');
    runDigua(['note', 'add', '--report', demo.folder, '--target', 'table:shop.orders', '--text', '改金額沒有包在 transaction 裡'], workspace.env);
    await page.getByRole('button', { name: '筆記' }).click();
    await expect(page.getByText('改金額沒有包在 transaction 裡').first()).toBeVisible();
  });

  test('畫面上選了什麼，digua context 就讀得到', async ({ page, demo, workspace }) => {
    await page.goto(demo.server.url);
    await page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first().dispatchEvent('click');
    await expect(page.locator('.status-bar')).toContainText('UpdateAsync');
    await expect.poll(() => runDigua(['context', '--report', demo.folder], workspace.env)).toContain('UpdateAsync');
  });
});
