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

  test.describe('規則：選了字按 Ctrl+C 是複製，沒選字才是中斷；Ctrl+Shift+V 貼上', () => {
    test('選 `digua-42` 按 Ctrl+C 複製到它，正在跑的程式沒停；不選字再按就中斷；貼上的指令照樣執行', async ({ page, demo, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.goto(demo.server.url);

      const panel = page.getByRole('region', { name: '終端機面板' });
      const output = panel.locator('.xterm-rows');

      await panel.locator('.xterm').click();
      await page.keyboard.type('echo digua-$((40+2)); sleep 60; echo stopped-$((1+1))');
      await page.keyboard.press('Enter');

      const printed = output.locator('> div').filter({ hasText: /^digua-42/ });

      await expect(printed).toBeVisible();

      const box = await printed.boundingBox();

      await page.mouse.dblclick((box?.x ?? 0) + 10, (box?.y ?? 0) + 5);
      await page.keyboard.press('Control+c');
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('digua-42');
      await expect(output).not.toContainText('^C');

      await page.keyboard.press('Control+c');
      await expect(output).toContainText('^C');

      await page.evaluate(() => navigator.clipboard.writeText('echo pasted-$((5+6))'));
      await page.keyboard.press('Control+Shift+v');
      await page.keyboard.press('Enter');
      await expect(output.locator('> div').filter({ hasText: /^pasted-11\s*$/ })).toBeVisible();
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
