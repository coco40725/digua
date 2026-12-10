import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from './support/fixtures';
import { attachGitLabOrigin, createShopRepository, runGit } from './support/git';
import type { Page } from '@playwright/test';

const ORDER_CAPTION = '/orders/:id/edit 會走到 6 個改動，寫入 3 張表';
const HEAD = 'origin/feature/order-audit';

function pushNewCommits(root: string, count: number): void {
  const pusher = path.join(root, 'pusher');

  execFileSync('git', ['clone', '--quiet', path.join(root, 'origin.git'), pusher]);
  runGit(pusher, 'checkout', '--quiet', 'feature/order-audit');

  for (let index = 0; index < count; index += 1) {
    writeFileSync(path.join(pusher, 'NOTES.md'), `later ${index}\n`);
    runGit(pusher, 'add', '-A');
    runGit(pusher, 'commit', '--quiet', '-m', `later ${index}`);
  }

  runGit(pusher, 'push', '--quiet', 'origin', 'feature/order-audit');
}

async function analyzeBranches(page: Page, repository: string): Promise<void> {
  await page.getByRole('button', { name: /從資料夾加入專案/ }).click();
  await page.getByText('直接貼路徑').click();
  await page.getByPlaceholder('例如 /home/me/shop').fill(repository);
  await page.getByRole('button', { name: '加入', exact: true }).click();
  await page.getByLabel('base：要合進去的 branch').fill('origin/main');
  await page.getByLabel('head：要審的 branch').fill(HEAD);
  await page.locator('form', { has: page.getByLabel('head：要審的 branch') }).getByRole('button', { name: '分析' }).click();
  await expect(page.locator('.canvas-header .caption')).toHaveText(ORDER_CAPTION, { timeout: 60_000 });
}

test.describe('報告跟 origin 比對', () => {
  test('origin 有新的 commit 時狀態列安靜地提示，按重新分析之後提示消失；起始頁的報告也能重新分析', async ({ page, workspace }) => {
    const repository = createShopRepository(workspace.root);

    attachGitLabOrigin(workspace.root, repository);

    const server = await workspace.start({ DIGUA_FRESHNESS_INTERVAL: '1' });
    const freshness = page.getByTestId('freshness');

    await page.goto(server.url);
    await analyzeBranches(page, repository);
    await expect(freshness.getByRole('button', { name: '重新分析' })).toBeVisible();
    await expect(freshness).not.toContainText('新的 commit');

    pushNewCommits(workspace.root, 2);

    await expect(freshness).toContainText(`${HEAD} 有 2 個新的 commit`, { timeout: 20_000 });
    await freshness.getByRole('button', { name: '重新分析' }).click();
    await expect(freshness).not.toContainText('新的 commit', { timeout: 60_000 });
    await expect(page.locator('.canvas-header .caption')).toHaveText(ORDER_CAPTION);
    await expect(freshness.getByRole('button', { name: '重新分析' })).toBeVisible();
    expect(runGit(repository, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main');

    await page.getByRole('link', { name: /回起始頁/ }).click();
    await page.getByRole('button', { name: `重新分析「origin/main → ${HEAD}」` }).click();
    await expect(page.locator('.canvas-header .caption')).toHaveText(ORDER_CAPTION, { timeout: 60_000 });
    server.stop();
  });
});
