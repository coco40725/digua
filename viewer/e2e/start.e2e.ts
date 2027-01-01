import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from './support/fixtures';
import { attachGitLabOrigin, createPlainRepository, createShopRepository, MERGE_REQUEST_LINK, mergeFeatureIntoMain } from './support/git';
import { fixtureRoot } from './support/paths';
import type { Page } from '@playwright/test';

const ORDER_CAPTION = '/orders/:id/edit 會走到 6 個改動，寫入 3 張表';

async function addByPath(page: Page, repository: string): Promise<void> {
  const pathField = page.getByPlaceholder('例如 /home/me/shop');

  await expect(async () => {
    if (!(await page.getByRole('heading', { name: '加入專案' }).isVisible())) {
      await page.getByRole('button', { name: /從資料夾加入專案/ }).click();
    }

    if (!(await pathField.isVisible())) {
      await page.getByText('直接貼路徑').click();
    }

    await expect(pathField).toBeVisible({ timeout: 1000 });
  }).toPass();
  await pathField.fill(repository);
  await page.getByRole('button', { name: '加入', exact: true }).click();
}

test.describe('功能：加入專案', () => {
  test.describe('規則：起始頁還沒有專案時，直接打開「加入專案」', () => {
    test('第一次打開，看到「加入專案」、家目錄捷徑，分析環境裡列出 TypeScript', async ({ page, workspace }) => {
      const server = await workspace.start();

      await page.goto(server.url);
      await expect(page.getByRole('heading', { name: '加入專案' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: '跳到' })).toContainText('家目錄');
      await expect(page.getByRole('region', { name: '分析環境' })).toContainText('TypeScript');
      server.stop();
    });
  });

  test.describe('規則：可以點資料夾一層層找到 repo，選了就加進左邊的專案清單', () => {
    test('從捷徑點進 `shop` 資料夾，按「選這個」，左邊清單出現 shop', async ({ page, workspace }) => {
      createShopRepository(workspace.home);

      const server = await workspace.start();

      await page.goto(server.url);
      await page.getByRole('button', { name: /從資料夾加入專案/ }).click();
      await page.getByRole('navigation', { name: '跳到' }).getByRole('button').first().click();
      await page.getByRole('button', { name: /^shop/ }).click();
      await expect(page.getByRole('navigation', { name: '目前的資料夾' })).toContainText('shop');
      await page.getByRole('button', { name: /選這個/ }).first().click();
      await expect(page.getByRole('complementary', { name: '專案' })).toContainText('shop');
      server.stop();
    });
  });

  test.describe('規則：git 不信任的 repo 要按下「信任並加入」才會加進來', () => {
    test('repo 的擁有者不是你，跳出視窗寫明要改的 `safe.directory`，按下去後 shop 出現在清單', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);
      const server = await workspace.start({ GIT_TEST_ASSUME_DIFFERENT_OWNER: '1' });

      await page.goto(server.url);
      await addByPath(page, repository);
      await expect(page.getByRole('heading', { name: '要信任這個 repo 嗎？' })).toBeVisible();
      await expect(page.getByText(`safe.directory ${repository}`)).toBeVisible();
      await page.getByRole('button', { name: '信任並加入' }).click();
      await expect(page.getByRole('complementary', { name: '專案' })).toContainText('shop');
      server.stop();
    });
  });

  test.describe('規則：不是 git repo 的資料夾加不進來，畫面會說原因', () => {
    test('貼上家目錄的路徑按加入，畫面寫「不在 git repo 裡」', async ({ page, workspace }) => {
      const server = await workspace.start();

      await page.goto(server.url);
      await addByPath(page, workspace.home);
      await expect(page.getByText(/不在 git repo 裡/)).toBeVisible();
      server.stop();
    });
  });

  test.describe('規則：專案多的時候可以打字找，名字或路徑符合就留下', () => {
    test('加到第 4 個專案才出現搜尋框，打 `bill` 只剩 billing；找不到時寫「沒有符合…的專案」', async ({ page, workspace }) => {
      const names = ['shop', 'billing', 'storefront', 'inventory'];
      const repositories = names.map((name) => createPlainRepository(workspace.root, name));
      const server = await workspace.start();
      const rail = page.getByRole('complementary', { name: '專案' });

      await page.goto(server.url);

      for (const [index, repository] of repositories.entries()) {
        await expect(rail.getByPlaceholder('找專案')).toHaveCount(index > 3 ? 1 : 0);
        await addByPath(page, repository);
        await expect(rail.getByRole('button', { name: new RegExp(`^${names[index]} `) })).toBeVisible();
        await expect(page.getByRole('heading', { name: '加入專案' })).toBeHidden();
      }

      await rail.getByPlaceholder('找專案').fill('bill');
      await expect(rail.locator('.rail-projects > li')).toHaveCount(1);
      await expect(rail).toContainText('billing');
      await rail.getByPlaceholder('找專案').fill('沒有這個');
      await expect(rail).toContainText('沒有符合「沒有這個」的專案');
      server.stop();
    });
  });
});

test.describe('功能：選要分析的 branch 或 MR', () => {
  test.describe('規則：選 branch 時，打一段字就只列出名字符合的 branch', () => {
    test('打 `order` 只剩 `feature/order-audit`，選單貼在欄位下方，點了就填進去', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);
      const server = await workspace.start();
      const field = page.getByLabel('要看哪個 branch');

      await page.goto(server.url);
      await addByPath(page, repository);
      await field.fill('order');

      const options = page.getByRole('option');

      await expect(options).toHaveText(['feature/order-audit']);

      const fieldBox = await field.boundingBox();
      const listBox = await page.getByRole('listbox').boundingBox();

      expect(Math.abs((listBox?.x ?? 0) - (fieldBox?.x ?? -100))).toBeLessThan(2);
      expect((listBox?.y ?? 0) - ((fieldBox?.y ?? 0) + (fieldBox?.height ?? 0))).toBeLessThan(8);

      await options.first().click();
      await expect(field).toHaveValue('feature/order-audit');
      await expect(page.getByRole('listbox')).toBeHidden();
      server.stop();
    });
  });

  test.describe('規則：貼上 MR 連結，就會找到專案和 MR 的內容來分析', () => {
    test('貼上 12 號 MR 的連結，按「分析這個 MR」，打開報告寫著走到 6 個改動、寫入 3 張表', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);

      attachGitLabOrigin(workspace.root, repository);

      const server = await workspace.start();

      await page.goto(server.url);
      await addByPath(page, repository);
      await page.getByPlaceholder('貼上 MR 連結，已合併的也可以').fill(MERGE_REQUEST_LINK);
      await page.getByRole('button', { name: '讀取' }).click();
      await expect(page.getByRole('form', { name: '貼上的 MR' })).toContainText('refs/merge-requests/12/head');
      await page.getByRole('button', { name: '分析這個 MR' }).click();
      await expect(page.locator('.canvas-header .caption')).toHaveText(ORDER_CAPTION, { timeout: 60_000 });
      server.stop();
    });
  });

  test.describe('規則：已經合併的 MR 也能分析，拿合併前的 base 來比', () => {
    test('MR 已經合進 main，分析結果還是 6 個改動、3 張表', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);

      attachGitLabOrigin(workspace.root, repository);
      mergeFeatureIntoMain(repository);

      const server = await workspace.start();

      await page.goto(server.url);
      await addByPath(page, repository);
      await page.getByPlaceholder('貼上 MR 連結，已合併的也可以').fill(MERGE_REQUEST_LINK);
      await page.getByRole('button', { name: '讀取' }).click();
      await page.getByRole('button', { name: '分析這個 MR' }).click();
      await expect(page.locator('.canvas-header .caption')).toHaveText(ORDER_CAPTION, { timeout: 60_000 });
      server.stop();
    });
  });
});

test.describe('功能：執行和取消分析', () => {
  test.describe('規則：分析做完，直接打開報告', () => {
    test('挑 `feature/order-audit` 打開架構，做完直接進到報告；回起始頁點最近開過的報告，又能打開', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);
      const server = await workspace.start();

      await page.goto(server.url);
      await addByPath(page, repository);
      await page.getByLabel('要看哪個 branch').fill('feature/order-audit');
      await page.getByRole('button', { name: '打開架構' }).click();
      await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible({ timeout: 60_000 });
      await page.getByRole('link', { name: /回起始頁/ }).click();
      await expect(page.getByRole('heading', { name: '最近開過的報告' })).toBeVisible();
      await page.locator('.recent-item', { hasText: '系統架構：feature/order-audit' }).click();
      await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
      server.stop();
    });
  });

  test.describe('規則：分析到一半可以取消，留在起始頁，馬上能再分析一次', () => {
    test('讀 TypeScript 時按取消，畫面寫「已取消分析」，再按一次就做完；報告裡的重新分析也能取消，不會寫成失敗', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);
      const holdFile = path.join(workspace.root, 'extractor-hold');
      const server = await workspace.start({ DIGUA_TYPESCRIPT_EXTRACTOR: path.join(fixtureRoot, 'held-extractor.cjs'), DIGUA_E2E_HOLD_FILE: holdFile });

      writeFileSync(holdFile, '');
      await page.goto(server.url);
      await addByPath(page, repository);
      await page.getByLabel('要看哪個 branch').fill('feature/order-audit');
      await page.getByRole('button', { name: '打開架構' }).click();
      await expect(page.locator('.substeps .current')).toContainText('TypeScript');
      await page.getByRole('button', { name: '取消分析' }).click();
      await expect(page.getByText('已取消分析 系統架構：feature/order-audit')).toBeVisible();

      rmSync(holdFile);
      await page.getByRole('button', { name: '打開架構' }).click();
      await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible({ timeout: 60_000 });

      writeFileSync(holdFile, '');
      const freshness = page.getByTestId('freshness');

      await freshness.getByRole('button', { name: '重新分析' }).click();
      await freshness.getByRole('button', { name: '取消', exact: true }).click();
      await expect(freshness.getByRole('button', { name: '重新分析' })).toBeVisible();
      await expect(freshness).not.toContainText('重新分析失敗');
      server.stop();
    });
  });

  test.describe('規則：分析失敗時，畫面寫出原因', () => {
    test('填不存在的 `feature/does-not-exist`，畫面寫「分析失敗」，git 的訊息裡看得到這個名字', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);
      const server = await workspace.start();

      await page.goto(server.url);
      await addByPath(page, repository);
      await page.getByLabel('要看哪個 branch').fill('feature/does-not-exist');
      await page.getByRole('button', { name: '打開架構' }).click();
      await expect(page.getByRole('heading', { name: /分析失敗/ })).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('.tool-message')).toContainText('feature/does-not-exist');
      server.stop();
    });
  });
});

test.describe('功能：最近開過的報告', () => {
  test.describe('規則：專案概況寫出前端、後端、資料庫、外部服務各有多少，資料取自最近一份系統架構報告', () => {
    test('打開架構時最左邊的卡片就在畫面裡；回起始頁，概況寫出幾張表，沒有寫「舊版 digua 做的」', async ({ page, workspace }) => {
      const repository = createShopRepository(workspace.root);
      const server = await workspace.start();

      await page.goto(server.url);
      await addByPath(page, repository);
      await page.getByRole('tab', { name: '系統架構' }).click();
      await page.getByRole('button', { name: '打開架構' }).click();
      await expect(page.getByRole('tab', { name: '系統架構', selected: true })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
      await expect(page.locator('.vue-flow__node').first()).toBeVisible();
      await page.waitForTimeout(500);

      const pane = await page.locator('.vue-flow').first().boundingBox();
      const leftmost = await page.locator('.vue-flow__node').evaluateAll((nodes) => Math.min(...nodes.map((node) => node.getBoundingClientRect().left)));

      expect(leftmost, '沒有改動卡時從整張圖的左上角開始，最左邊的卡片在畫面裡').toBeGreaterThanOrEqual((pane?.x ?? 0) - 1);
      await page.getByRole('link', { name: /回起始頁/ }).click();
      await expect(page.getByRole('list', { name: '架構圖上的四個區' })).toContainText('張表');
      await expect(page.getByText('舊版 digua 做的')).toHaveCount(0);
      server.stop();
    });
  });
});
