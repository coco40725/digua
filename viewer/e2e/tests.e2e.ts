import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { viewerRoot } from './support/paths';
import { startServe, type RunningServer } from './support/server';

interface CaseInput {
  rule: string;
  name: string;
  level?: string;
  proof?: { steps: string[]; target: string };
}

const createCase = ({ rule, name, level = 'unit', proof }: CaseInput, index: number) => ({
  id: `cs:Shop.Tests:M:Shop.HandOff.Case${index}`,
  groups: ['HandOff'],
  name,
  tags: [{ name: 'Feature', value: '生產紀錄／交班' }, { name: 'Rule', value: rule }],
  level,
  proof,
  location: { path: 'Shop.Tests/HandOff.cs', start_line: index + 1, end_line: index + 2 },
});

const SIGNED = '簽名之後才能交班';
const LATE = '超過時間會自動交班';
const CASES = [
  createCase({ rule: SIGNED, name: '沒簽名：會被擋下' }, 0),
  createCase({ rule: SIGNED, name: '簽了名：交得出去' }, 1),
  createCase({ rule: SIGNED, name: '改了代號：要重簽' }, 2),
  createCase({ rule: LATE, name: '隔天才打開：已經交班', level: 'integration', proof: { steps: ['HandOff.Late'], target: 'MySqlConnection' } }, 3),
  { id: 'cs:Shop.Tests:M:Shop.PriceTests.Load_NoRate_ReturnsZero', groups: ['PriceTests'], name: 'Load_NoRate_ReturnsZero', tags: [], level: 'unit', location: { path: 'Shop.Tests/PriceTests.cs', start_line: 1, end_line: 2 } },
];

async function openTests(page: Page, server: RunningServer): Promise<void> {
  await page.goto(server.url);
  await page.locator('.activity-rail').getByRole('button', { name: '測試' }).click();
}

test.describe('功能：測試清單', () => {
  let server: RunningServer;

  test.beforeEach(async ({ page, workspace }) => {
    const folder = path.join(workspace.root, 'tested-report');
    const report = JSON.parse(readFileSync(path.join(viewerRoot, 'demo/report.json'), 'utf8')) as Record<string, unknown>;

    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, 'view-data.json'), JSON.stringify({ ...report, test_cases: CASES }));
    server = await startServe(['--report', folder], workspace.env);
    await openTests(page, server);
  });

  test.afterEach(() => server.stop());

  test.describe('規則：一條規則先列 2 個例子，其他的展開才看得到', () => {
    test('「簽名之後才能交班」有 3 個例子：先列 2 個，按「還有 1 個例子」全列，按「收合」又收回去', async ({ page }) => {
      const pane = page.locator('.tests-pane');

      await expect(pane.getByRole('heading', { name: SIGNED })).toBeVisible();
      await expect(pane.getByText('改了代號：要重簽')).toBeHidden();
      await pane.getByRole('button', { name: '還有 1 個例子' }).click();
      await expect(pane.getByText('改了代號：要重簽')).toBeVisible();
      await pane.getByRole('button', { name: '收合' }).click();
      await expect(pane.getByText('改了代號：要重簽')).toBeHidden();
    });
  });

  test.describe('規則：搜尋找不到時會說出來，沒寫規則的測試裡有符合的也會提', () => {
    test('搜尋「重簽」：找出收起來的例子並標出這兩個字；搜尋「換版」找不到，說明可以換個說法', async ({ page }) => {
      const pane = page.locator('.tests-pane');

      await page.getByPlaceholder('搜尋測試').fill('重簽');
      await expect(pane.locator('mark')).toHaveText(['重簽']);
      await expect(pane.getByRole('heading', { name: LATE })).toBeHidden();
      await page.getByPlaceholder('搜尋測試').fill('換版');
      await expect(pane).toContainText('找不到「換版」相關的測試');
      await expect(pane).toContainText('可以換個說法');
    });

    test('搜尋「norate」：有寫規則的找不到，寫出沒寫規則的還有 1 個符合，點了就看得到', async ({ page }) => {
      const pane = page.locator('.tests-pane');

      await page.getByPlaceholder('搜尋測試').fill('norate');
      await expect(pane).toContainText('這裡找不到「norate」相關的測試');
      await pane.getByRole('button', { name: '沒寫規則的測試裡，還有 1 個符合' }).click();
      await expect(pane.locator('mark')).toHaveText(['NoRate']);
    });
  });

  test.describe('規則：點例子就看得到它是哪一種測試，和判斷的依據', () => {
    test('點「隔天才打開：已經交班」：細節寫「整合」，也寫它碰到 `MySqlConnection`', async ({ page }) => {
      await page.locator('.tests-pane').getByRole('button', { name: '隔天才打開' }).click();

      const drawer = page.locator('.side-drawer');

      await expect(drawer.getByRole('heading', { name: '隔天才打開：已經交班' })).toBeVisible();
      await expect(drawer).toContainText('整合');
      await expect(drawer).toContainText('MySqlConnection');
    });
  });

  test.describe('規則：沒寫規則的測試另外放，不跟有寫規則的混在一起', () => {
    test('`PriceTests` 平常不列；點「沒寫規則的測試」才看得到，名稱照原本的英文，按回去又是有寫規則的', async ({ page }) => {
      await expect(page.locator('.tests-sidebar')).not.toContainText('PriceTests');
      await page.getByRole('button', { name: /^沒寫規則的測試/ }).click();
      await expect(page.locator('.tests-pane')).toContainText('NoRate_ReturnsZero');
      await page.getByRole('button', { name: /^回到有寫規則的測試/ }).click();
      await expect(page.locator('.tests-pane').getByRole('heading', { name: SIGNED })).toBeVisible();
    });
  });
});
