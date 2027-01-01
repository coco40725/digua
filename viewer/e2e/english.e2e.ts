import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { attachGitLabOrigin, createShopRepository, MERGE_REQUEST_LINK } from './support/git';

test.use({ locale: 'en-US' });

const CJK = /[一-鿿]/;

async function listChineseLines(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const clone = document.body.cloneNode(true) as HTMLElement;

    clone.querySelectorAll('.code, code, pre, .recent-title, .rail-projects, .language-switch').forEach((element: Element) => element.remove());

    return clone.innerText;
  }).then((text) => text.split('\n').filter((line) => CJK.test(line)));
}

async function addByPath(page: Page, repository: string): Promise<void> {
  await page.getByText('Paste a path instead').click();
  await page.getByPlaceholder('e.g. /home/me/shop').fill(repository);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
}

test.describe('功能：畫面語言', () => {
  test.describe('規則：切換語言，畫面和伺服器的訊息一起換', () => {
    test('按「繁體中文」，分頁變成「MR 審核」，再按 English 變回來', async ({ page, demo }) => {
      await page.goto(demo.server.url);
      await expect(page.getByRole('tab', { name: 'MR review' })).toBeVisible();
      await page.getByRole('button', { name: '繁體中文' }).click();
      await expect(page.getByRole('tab', { name: 'MR 審核' })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
      await page.getByRole('button', { name: 'English' }).click();
      await expect(page.getByRole('tab', { name: 'MR review' })).toBeVisible();
    });

    test('切成中文後加入不是 repo 的資料夾，錯誤訊息是「不在 git repo 裡」', async ({ page, workspace }) => {
      const server = await workspace.start();

      await page.goto(server.url);
      await page.getByRole('button', { name: '繁體中文' }).click();
      await expect(page.getByRole('heading', { name: '加入專案' })).toBeVisible();
      await page.getByText('直接貼路徑').click();
      await page.getByPlaceholder('例如 /home/me/shop').fill(workspace.home);
      await page.getByRole('button', { name: '加入', exact: true }).click();
      await expect(page.getByText(/不在 git repo 裡/)).toBeVisible();
      server.stop();
    });
  });

  test.describe('規則：英文畫面裡不會漏出中文', () => {
    test('英文瀏覽器打開起始頁、加入失敗的資料夾，畫面找不到中文', async ({ page, workspace }) => {
      const server = await workspace.start();

      await page.goto(server.url);
      await expect(page.getByRole('heading', { name: 'Add a project' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: /./ }).first()).toContainText('Home');
      await addByPath(page, workspace.home);
      await expect(page.getByText(/is not inside a git repository/)).toBeVisible();
      expect(await listChineseLines(page)).toEqual([]);
      server.stop();
    });

    test('分析一個 MR，MR 審核和系統架構兩頁都找不到中文', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);

      attachGitLabOrigin(workspace.root, repository);

      const server = await workspace.start();

      await page.goto(server.url);
      await addByPath(page, repository);
      await page.getByPlaceholder('Paste an MR link (merged ones work too)').fill(MERGE_REQUEST_LINK);
      await page.getByRole('button', { name: 'Load' }).click();
      await page.getByRole('button', { name: 'Analyze this MR' }).click();
      await expect(page.getByRole('tab', { name: 'MR review' })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole('button', { name: 'Changes only' })).toBeVisible();
      expect(await listChineseLines(page)).toEqual([]);
      await page.getByRole('tab', { name: 'Architecture' }).click();
      await expect(page.getByPlaceholder(/entry point/i)).toBeVisible();
      expect(await listChineseLines(page)).toEqual([]);
      server.stop();
    });
  });
});
