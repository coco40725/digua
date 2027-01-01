import { expect, test } from './support/fixtures';

test.describe('功能：終端機面板', () => {
  test.describe('規則：用 `digua serve` 打開報告，終端機就在右邊，直接可以打字', () => {
    test('打 `echo digua-$((40+2))` 印出 digua-42，重新整理後還看得到', async ({ page, demo }) => {
      await page.goto(demo.server.url);
      const panel = page.getByRole('region', { name: '終端機面板' });

      await expect(panel.getByRole('status')).toHaveText('執行中');
      await expect(page.locator('.terminal-dock')).toHaveClass(/right/);
      await panel.locator('.xterm').click();
      await page.keyboard.type('echo digua-$((40+2))');
      await page.keyboard.press('Enter');
      await expect(panel.locator('.xterm-rows')).toContainText('digua-42');

      await page.reload();
      await expect(page.getByRole('region', { name: '終端機面板' }).locator('.xterm-rows')).toContainText('digua-42');
    });
  });

  test.describe('規則：終端機停在右邊或下面、有沒有收起來，下次打開都記得', () => {
    test('停到下面再收起，重新整理後還是收著，打開時仍在下面', async ({ page, demo }) => {
      await page.goto(demo.server.url);
      const panel = page.getByRole('region', { name: '終端機面板' });
      const railButton = page.getByRole('button', { name: '終端機', exact: true });

      await page.getByRole('button', { name: '停靠在下面' }).click();
      await expect(page.locator('.terminal-dock')).toHaveClass(/bottom/);
      await page.getByRole('button', { name: '收起終端機（Ctrl+`）' }).click();
      await expect(panel).toBeHidden();
      await expect(railButton).toHaveAttribute('aria-pressed', 'false');

      await page.reload();
      await expect(page.getByRole('region', { name: '終端機面板' })).toBeHidden();
      await railButton.click();
      await expect(page.getByRole('region', { name: '終端機面板' })).toBeVisible();
      await expect(page.locator('.terminal-dock')).toHaveClass(/bottom/);
    });
  });
});
