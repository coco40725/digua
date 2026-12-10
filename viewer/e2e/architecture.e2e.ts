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
    await page.locator('.dependency-canvas').getByRole('button', { name: '在局部圖打開 OrderRepository' }).click();
    await expect(page.getByText('implements IOrderRepository')).toBeVisible();
    await expect(page.locator('.vue-flow__edge.edge-implements')).not.toHaveCount(0);
  });

  test('分頁版面：勾路線直接切到局部圖、分頁標出條數，點地圖分頁切回來', async ({ page }) => {
    const focusTab = page.getByRole('tab', { name: /局部圖/ });
    const mapTab = page.getByRole('tab', { name: '相依地圖' });

    await page.getByRole('group', { name: '局部圖的位置' }).getByRole('button', { name: '分頁' }).click();
    await checkFirstRoute(page);
    await expect(focusTab).toHaveAttribute('aria-selected', 'true');
    await expect(focusTab).toContainText('1');
    await mapTab.click();
    await expect(mapTab).toHaveAttribute('aria-selected', 'true');
  });

  test('先看到分層的相依地圖：前端在左、後端在右各一框，線上沒有數字，測試只留數量', async ({ page }) => {
    const map = page.locator('.dependency-canvas');
    const backend = map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true });
    const orders = map.getByRole('button', { name: '打開 orders 的下一層', exact: true });

    await expect(backend).toBeVisible();
    await expect(page.getByRole('group', { name: '地圖' })).toHaveCount(0);
    expect((await orders.boundingBox())?.x ?? Number.POSITIVE_INFINITY).toBeLessThan((await backend.boundingBox())?.x ?? 0);
    await expect(map.locator('.dep-frame', { hasText: '前端' })).toBeVisible();
    await expect(map.locator('.dep-count')).toHaveCount(0);
    await expect(page.getByText('沒畫：1 個測試、1 個根目錄檔案')).toBeVisible();
    await expect(page.getByText('沒有 .digua/architecture.yml，不檢查分層')).toBeVisible();
  });

  test('點專案往下一層、點 namespace 再一層，點類別打開局部圖，路徑可以回到最上層', async ({ page }) => {
    const map = page.locator('.dependency-canvas');
    const trail = page.getByRole('navigation', { name: '相依地圖的位置' });

    await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();
    await expect(trail.locator('[aria-current]')).toHaveText('Shop.Api');
    await map.getByRole('button', { name: '打開 Orders 的下一層', exact: true }).click();
    await expect(trail.locator('[aria-current]')).toHaveText('Orders');
    await map.getByRole('button', { name: '在局部圖打開 OrderAudit' }).click();
    await expect(page.getByRole('heading', { name: '局部圖：OrderAudit' })).toBeVisible();
    await trail.getByRole('button', { name: '相依地圖' }).click();
    await expect(trail.locator('[aria-current]')).toHaveText('相依地圖');
  });

  test('展開一層後資料夾卡的名字後面加斜線，下面寫出各種卡的張數；最上層照舊', async ({ page }) => {
    const map = page.locator('.dependency-canvas');

    await expect(map.locator('.dep-card').first()).toBeVisible();
    await expect(map.locator('.dep-card .kinds')).toHaveCount(0);
    await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();

    const orders = map.getByRole('button', { name: '打開 Orders 的下一層', exact: true });

    await expect(orders.locator('.title')).toHaveText('Orders/');
    await expect(orders.locator('.kinds')).toHaveText('6 class · 1 interface');
  });

  test('展開一層後外面的單元收成上下兩條和卡上的標籤，可以切成矩陣，上一頁切回圖', async ({ page }) => {
    const map = page.locator('.dependency-canvas');
    const layouts = page.getByRole('group', { name: '這一層怎麼畫' });

    await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();
    await expect(map.locator('.dep-strip')).not.toHaveCount(0);
    await expect(map.locator('.dep-card.outside')).toHaveCount(0);
    await expect(map.locator('.dep-node .names .name')).not.toHaveCount(0);
    await map.locator('.dep-strip .pick').first().focus();
    await expect(map.locator('.dep-node .name.lit')).not.toHaveCount(0);
    await map.locator('.dep-strip .pick').first().blur();
    await expect(map.locator('.dep-node .name.lit')).toHaveCount(0);
    await map.locator('.dep-strip .pick').first().press('Enter');
    await map.locator('.dep-strip .pick').first().blur();
    await expect(map.locator('.dep-strip .pick').first()).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.move(0, 0);
    await expect(map.locator('.dep-node .name.lit')).not.toHaveCount(0);

    await layouts.getByRole('button', { name: '矩陣' }).click();
    await expect(page).toHaveURL(/matrix=1/);
    await expect(map.locator('.matrix-scroll .cell')).not.toHaveCount(0);
    await map.locator('.matrix-scroll .cell').first().focus();
    await expect(map.locator('.matrix-scroll .row-band')).toHaveCount(1);
    await expect(map.locator('.matrix-info')).not.toContainText('用到第');
    await map.locator('.matrix-scroll .cell').first().press('Enter');
    await expect(map.getByRole('region', { name: '引用細節' })).toBeVisible();

    await page.goBack();
    await expect(map.locator('.matrix-scroll')).toHaveCount(0);
    await expect(layouts.getByRole('button', { name: '圖' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('搜尋類別直接跳到列著它的那一層，把卡標出來，網址只有數字', async ({ page }) => {
    const map = page.locator('.dependency-canvas');
    const trail = page.getByRole('navigation', { name: '相依地圖的位置' });

    await page.getByPlaceholder('找檔案或類別…').fill('OrderRepository');
    await page.keyboard.press('Enter');
    await expect(trail.locator('[aria-current]')).toHaveText('Orders');
    await expect(map.locator('.dep-card.located')).toHaveAccessibleName('在局部圖打開 OrderRepository');
    await expect(page).toHaveURL(/#\/architecture\/dependencies\/\d+\?card=\d+&report=[0-9a-z]{7}$/);
    await expect(page.getByRole('button', { name: '全部展開' })).toHaveCount(0);
  });

  test('已選清單的定位：跳到那張卡所在的層；上一頁回到定位前的那一層', async ({ page }) => {
    const map = page.locator('.dependency-canvas');
    const trail = page.getByRole('navigation', { name: '相依地圖的位置' });

    await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();
    await map.getByRole('button', { name: '打開 Orders 的下一層', exact: true }).click();
    await map.getByRole('button', { name: '在局部圖打開 OrderAudit' }).click();
    await trail.getByRole('button', { name: '相依地圖' }).click();
    await expect(trail.locator('[aria-current]')).toHaveText('相依地圖');
    await page.getByRole('button', { name: '第 1 個選取：OrderAudit，移到畫布上' }).click();
    await expect(trail.locator('[aria-current]')).toHaveText('Orders');
    await expect(map.locator('.dep-card.located')).toHaveAccessibleName('在局部圖打開 OrderAudit');

    await page.goBack();
    await expect(trail.locator('[aria-current]')).toHaveText('相依地圖');
    await expect(map.locator('.dep-card.located')).toHaveCount(0);
    await page.goForward();
    await expect(map.locator('.dep-card.located')).toHaveAccessibleName('在局部圖打開 OrderAudit');
  });
});
