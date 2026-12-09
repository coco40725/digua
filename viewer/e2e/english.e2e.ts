import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { createShopRepository } from './support/git';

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

test.describe('English', () => {
  test('an English browser gets the start page and server messages in English', async ({ page, workspace }) => {
    const server = await workspace.start();

    await page.goto(server.url);
    await expect(page.getByRole('heading', { name: 'Add a project' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: /./ }).first()).toContainText('C: drive');
    await addByPath(page, workspace.home);
    await expect(page.getByText(/is not inside a git repository/)).toBeVisible();
    expect(await listChineseLines(page)).toEqual([]);
    server.stop();
  });

  test('an analysis opens an English report with no Chinese left in the interface', async ({ page, workspace }) => {
    const repository = createShopRepository(workspace.root);
    const server = await workspace.start();

    await page.goto(server.url);
    await addByPath(page, repository);
    await page.getByLabel('base: the branch to merge into').fill('main');
    await page.getByLabel('head: the branch to review').fill('feature/order-audit');
    await page.locator('form', { has: page.getByLabel('head: the branch to review') }).getByRole('button', { name: 'Analyze' }).click();
    await expect(page.getByRole('tab', { name: 'MR review' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Changes only' })).toBeVisible();
    expect(await listChineseLines(page)).toEqual([]);
    await page.getByRole('tab', { name: 'Architecture' }).click();
    await expect(page.getByPlaceholder(/entry point/i)).toBeVisible();
    expect(await listChineseLines(page)).toEqual([]);
    server.stop();
  });

  test('the language switch flips the page and the server to Chinese and back', async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await expect(page.getByRole('tab', { name: 'MR review' })).toBeVisible();
    await page.getByRole('button', { name: '繁體中文' }).click();
    await expect(page.getByRole('tab', { name: 'MR 審核' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.getByRole('tab', { name: 'MR review' })).toBeVisible();
  });

  test('after switching to Chinese, server messages come back in Chinese', async ({ page, workspace }) => {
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
