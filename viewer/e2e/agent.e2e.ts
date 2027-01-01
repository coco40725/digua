import { runDigua } from './support/cli';
import { expect, test } from './support/fixtures';

test.describe('功能：agent 聚焦', () => {
  test.describe('規則：agent 聚焦算一步，上一頁回到原本看的地方，下一頁再回到聚焦', () => {
    test('聚焦「訂單稽核」後按上一頁回到 MR 審核，重新整理也不會被拉走，按下一頁又看到聚焦', async ({ page, demo, workspace }) => {
      const chip = page.locator('.agent-chip', { hasText: 'agent 聚焦：訂單稽核' });

      await page.goto(demo.server.url);
      await expect(page.locator('.canvas-header .caption')).toContainText('/orders/:id/edit');
      runDigua(['focus', '--report', demo.folder, '--seed', 'table:shop.order_audit', '--name', '訂單稽核'], workspace.env);
      await expect(chip).toBeVisible();
      await expect(page).toHaveURL(/agent=/);

      await page.reload();
      await expect(chip).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('tab', { name: 'MR 審核' })).toHaveAttribute('aria-selected', 'true');
      await expect(chip).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole('button', { name: '回到 agent 聚焦：訂單稽核' })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'MR 審核' })).toHaveAttribute('aria-selected', 'true');
      await page.goForward();
      await expect(chip).toBeVisible();
    });
  });

  test.describe('規則：打開畫面之前就有的聚焦不會把人拉過去，只留一顆按鈕', () => {
    test('上次的聚焦留成「回到 agent 聚焦」按鈕，這次新的聚焦才切過去', async ({ page, demo, workspace }) => {
      const oldChip = page.locator('.agent-chip', { hasText: 'agent 聚焦：上次的稽核' });
      const newChip = page.locator('.agent-chip', { hasText: 'agent 聚焦：這次的稽核' });

      runDigua(['focus', '--report', demo.folder, '--seed', 'table:shop.order_audit', '--name', '上次的稽核'], workspace.env);
      await page.goto(demo.server.url);
      await expect(page.getByRole('button', { name: '回到 agent 聚焦：上次的稽核' })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'MR 審核' })).toHaveAttribute('aria-selected', 'true');
      await expect(oldChip).toHaveCount(0);

      runDigua(['focus', '--report', demo.folder, '--seed', 'table:shop.order_audit', '--name', '這次的稽核'], workspace.env);
      await expect(newChip).toBeVisible();
    });
  });

  test.describe('規則：畫面上選了什麼，agent 用 `digua context` 就讀得到', () => {
    test('點了 UpdateAsync，`digua context` 的輸出裡有它', async ({ page, demo, workspace }) => {
      await page.goto(demo.server.url);
      await page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first().dispatchEvent('click');
      await expect(page.locator('.status-bar')).toContainText('UpdateAsync');
      await expect.poll(() => runDigua(['context', '--report', demo.folder], workspace.env)).toContain('UpdateAsync');
    });
  });
});
