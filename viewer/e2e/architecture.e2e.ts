import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

async function checkFirstRoute(page: Page): Promise<void> {
  await page.getByPlaceholder('找入口，或輸入表名').fill('PUT /orders');
  await page.locator('.entry-catalog').getByRole('button', { name: /^PUT \/orders\/\{id\}/ }).click();
  await page.locator('.entry-catalog').getByRole('checkbox').first().check();
}

test.describe('系統架構', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test('入口照頁面、API 分組，搜尋表名只留下碰到那張表的入口', async ({ page }) => {
    const catalog = page.locator('.entry-catalog');

    await expect(catalog).toContainText('頁面');
    await expect(catalog).toContainText('PUT /orders/{id}');
    await page.getByPlaceholder('找入口，或輸入表名').fill('order_audit');
    await expect(catalog).toContainText('PUT /orders/{id}');
    await expect(catalog).not.toContainText('Query.order');
  });

  test('勾一條路線，局部圖從右邊並排滑出，排出頁面到資料表四欄', async ({ page }) => {
    await checkFirstRoute(page);
    await expect(page.getByText(/^路線：1 條/)).toBeVisible();
    await expect(page.locator('.vue-flow__node', { hasText: 'shop.order_audit' }).first()).toBeVisible();
    await expect(page.locator('.vue-flow__edge.animated')).not.toHaveCount(0);
  });

  test('介面和實作之間的線寫「實作」，類別卡寫出 implements，不畫成互相呼叫', async ({ page }) => {
    await page.getByPlaceholder('找檔案或類別…').fill('OrderRepository');
    await page.keyboard.press('Enter');
    await expect(page.getByText('implements IOrderRepository')).toBeVisible();
    await expect(page.locator('.vue-flow__edge.edge-implements')).not.toHaveCount(0);
  });

  test('分頁版面：勾路線直接切到局部圖、分頁標出條數，點系統地圖切回來', async ({ page }) => {
    const focusTab = page.getByRole('tab', { name: /局部圖/ });
    const mapTab = page.getByRole('tab', { name: '系統地圖' });

    await page.getByRole('group', { name: '局部圖的位置' }).getByRole('button', { name: '分頁' }).click();
    await checkFirstRoute(page);
    await expect(focusTab).toHaveAttribute('aria-selected', 'true');
    await expect(focusTab).toContainText('1');
    await mapTab.click();
    await expect(mapTab).toHaveAttribute('aria-selected', 'true');
  });

});
