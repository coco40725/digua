import { expect, test } from './support/fixtures';

test.describe('終端機面板', () => {
  test('serve 打開的頁面右邊就是終端機，打的字會跑，重新整理接得回原本的工作階段', async ({ page, demo }) => {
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

  test('改停在下面、收起來畫布就回到全幅，位置和收合重新整理後都記得', async ({ page, demo }) => {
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
