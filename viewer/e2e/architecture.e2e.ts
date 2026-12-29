import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

async function checkFirstRoute(page: Page): Promise<void> {
  await page.getByPlaceholder('找入口，或輸入表名').fill('PUT /orders');
  await page.locator('.entry-catalog').getByRole('button', { name: /^PUT \/orders\/\{id\}/ }).click();
  await page.locator('.entry-catalog').getByRole('checkbox').first().check();
}

async function expandUntilFile(tree: Locator, name: RegExp): Promise<void> {
  for (let round = 0; round < 6 && (await tree.getByRole('button', { name }).count()) === 0; round++) {
    const closed = tree.locator('li[role="treeitem"][aria-expanded="false"] > button.folder');

    if ((await closed.count()) === 0) return;
    await closed.first().click();
  }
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

  test('後端中間收起來的卡點開後還在，再點一次就收回去', async ({ page }) => {
    const cards = page.locator('.vue-flow__node');
    const expand = page.getByRole('button', { name: /^展開 \d+ 步$/ });
    const collapse = cards.getByRole('button', { name: '收合', exact: true });

    await checkFirstRoute(page);
    await expect(expand.first()).toHaveAttribute('aria-expanded', 'false');
    await expand.first().dispatchEvent('click');
    await expect(collapse).toHaveCount(1);

    const expandedCount = await cards.count();

    await collapse.dispatchEvent('click');
    await expect(collapse).toHaveCount(0);
    expect(await cards.count()).toBeLessThan(expandedCount);
  });

  test('分頁版面打開局部圖時收起側欄，局部圖還在，不會跳回相依地圖', async ({ page }) => {
    const focusHeading = page.getByRole('heading', { name: '局部圖：OrderRepository' });

    await page.getByRole('group', { name: '局部圖的位置' }).getByRole('button', { name: '分頁' }).click();
    await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderRepository');
    await page.keyboard.press('Enter');
    await page.locator('.dependency-canvas').getByRole('button', { name: '在局部圖打開 OrderRepository' }).click();
    await expect(focusHeading).toBeVisible();
    await page.getByRole('button', { name: '收起側欄' }).click();
    await page.waitForTimeout(600);
    await expect(focusHeading).toBeVisible();
  });

  test('方法列的看細節只看這個方法，最上面的看完整檔案換成整個檔案的細節', async ({ page }) => {
    await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderRepository');
    await page.keyboard.press('Enter');
    await page.locator('.dependency-canvas').getByRole('button', { name: '在局部圖打開 OrderRepository' }).click();

    const row = page.locator('.vue-flow__node li', { hasText: /^.*SaveAsync/ }).first();

    await row.getByRole('button', { name: '看細節' }).dispatchEvent('click');
    await expect(page.locator('.detail-header h2')).toHaveText(/SaveAsync/);
    await page.locator('.detail-header').getByRole('button', { name: '看完整檔案' }).click();
    await expect(page.locator('.detail-header h2')).toHaveText('OrderRepository');
  });

  test('介面和實作之間的線寫「實作」，類別卡寫出 implements，實作的那一列寫出它實作哪個方法，不畫成互相呼叫', async ({ page }) => {
    await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderRepository');
    await page.keyboard.press('Enter');
    await page.locator('.dependency-canvas').getByRole('button', { name: '在局部圖打開 OrderRepository' }).click();
    await expect(page.getByText(/implements IOrderRepository$/)).toBeVisible();
    await expect(page.getByText(/^implements IOrderRepository\.\w+/).first()).toBeVisible();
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
    await expect(map.locator('.dep-frame.frontend')).toBeVisible();
    await expect(map.locator('.region-strip .lane', { hasText: '前端' })).toBeVisible();
    await expect(map.locator('.dep-count')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: /檢核/ })).toBeVisible();
    await expect(page.locator('.health-pill')).toBeVisible();
  });

  test('點卡片固定亮起它的連線，再點一次取消；點卡片右側按鈕才往下一層', async ({ page }) => {
    const map = page.locator('.dependency-canvas');
    const trail = page.getByRole('navigation', { name: '相依地圖的位置' });
    const apiCard = map.getByRole('button', { name: '標出 Shop.Api 的連線', exact: true });

    await apiCard.click();
    await page.mouse.move(0, 0);
    await expect(apiCard).toHaveAttribute('aria-pressed', 'true');
    await expect(trail.locator('[aria-current]')).toHaveText('相依地圖');
    await expect(map.locator('.dep-card.lit')).not.toHaveCount(0);
    await expect(map.locator('.dep-node.dimmed, .dep-card.dimmed')).not.toHaveCount(0);

    await apiCard.click();
    await page.mouse.move(0, 0);
    await expect(apiCard).toHaveAttribute('aria-pressed', 'false');
    await expect(map.locator('.dep-card.lit')).toHaveCount(0);
    await expect(map.locator('.dep-node.dimmed, .dep-card.dimmed')).toHaveCount(0);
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

  test('類別卡上的詳細資料按鈕在右邊打開類別的詳細資料，不加進局部圖', async ({ page }) => {
    const map = page.locator('.dependency-canvas');
    const trail = page.getByRole('navigation', { name: '相依地圖的位置' });

    await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();
    await map.getByRole('button', { name: '打開 Orders 的下一層', exact: true }).click();
    await map.locator('.dep-card', { hasText: 'OrderAudit' }).getByRole('button', { name: '看細節' }).click();
    await expect(page.locator('.side-drawer .content')).toContainText('OrderAudit');
    await expect(page.getByRole('heading', { name: '局部圖：OrderAudit' })).toHaveCount(0);
    await expect(trail.locator('[aria-current]')).toHaveText('Orders');
  });

  test('展開一層後資料夾卡的名字後面加斜線，下面寫出各種卡的張數；最上層照舊', async ({ page }) => {
    const map = page.locator('.dependency-canvas');

    await expect(map.locator('.dep-card').first()).toBeVisible();
    await expect(map.locator('.dep-card .kinds')).toHaveCount(0);
    await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();

    const orders = map.getByRole('button', { name: '標出 Orders 的連線', exact: true });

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

    await layouts.getByRole('button', { name: '探索' }).click();
    await expect(page).toHaveURL(/matrix=2/);
    await expect(page.locator('.explorer-view')).toBeVisible();
    await expect(page.locator('.explorer-auto-note')).toHaveCount(0);

    await page.goBack();
    await expect(layouts.getByRole('button', { name: '圖' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('搜尋類別直接跳到列著它的那一層，把卡標出來，網址只有數字', async ({ page }) => {
    const map = page.locator('.dependency-canvas');
    const trail = page.getByRole('navigation', { name: '相依地圖的位置' });

    await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderRepository');
    await page.keyboard.press('Enter');
    await expect(trail.locator('[aria-current]')).toHaveText('Orders');
    await expect(map.locator('.dep-card.located')).toHaveAccessibleName('標出 OrderRepository 的連線');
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
    await expect(map.locator('.dep-card.located')).toHaveAccessibleName('標出 OrderAudit 的連線');

    await page.goBack();
    await expect(trail.locator('[aria-current]')).toHaveText('相依地圖');
    await expect(map.locator('.dep-card.located')).toHaveCount(0);
    await page.goForward();
    await expect(map.locator('.dep-card.located')).toHaveAccessibleName('標出 OrderAudit 的連線');
  });

  test('檢核的項目在左側欄列出，選了哪一項切到別的畫面再回來還在', async ({ page }) => {
    await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: /檢核/ }).click();

    const sidebar = page.getByRole('navigation', { name: '檢核' });
    const detailTitle = page.locator('.check-detail h2');

    await expect(sidebar.getByRole('button')).toHaveCount(4);
    await expect(page.locator('.activity-rail .badge')).toHaveText(String(await sidebar.getByText('注意', { exact: true }).count()));
    await expect(sidebar.getByRole('button', { name: /循環相依/ })).toHaveAttribute('aria-current', 'page');
    await expect(detailTitle).toHaveText('循環相依');
    await sidebar.getByRole('button', { name: /沒有測試引用的類別/ }).click();
    await expect(detailTitle).toHaveText('沒有測試引用的類別');
    await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: '導覽' }).click();
    await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: /檢核/ }).click();
    await expect(detailTitle).toHaveText('沒有測試引用的類別');
  });

  test('檢核是左邊自己的一格，切到路徑就離開檢核、回到相依地圖', async ({ page }) => {
    const rail = page.getByRole('navigation', { name: '側欄' });

    await rail.getByRole('button', { name: '路徑' }).click();
    await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: /檢核/ }).click();

    await expect(rail.getByRole('button', { name: /檢核/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('navigation', { name: '檢核' })).toBeVisible();

    await rail.getByRole('button', { name: '路徑' }).click();
    await expect(page.getByRole('navigation', { name: '檢核' })).toHaveCount(0);
    await expect(page.locator('.dependency-canvas')).toBeVisible();
    await expect(page.getByRole('tab', { name: '相依地圖' })).toHaveCount(0);
  });

  test('從檢核搜尋類別，切回相依地圖並標出那張卡', async ({ page }) => {
    await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: /檢核/ }).click();
    await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderRepository');
    await page.keyboard.press('Enter');

    await expect(page.locator('.dependency-canvas')).toBeVisible();
    await expect(page.locator('.dependency-canvas .dep-card.located')).toHaveAccessibleName('標出 OrderRepository 的連線');
  });

  test('從檢核點檔案樹裡的檔案，切回相依地圖', async ({ page }) => {
    const tree = page.getByRole('tree', { name: '專案檔案' });

    await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: /檢核/ }).click();
    await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: '檔案' }).click();
    await expandUntilFile(tree, /OrderRepository/);
    await tree.getByRole('button', { name: /OrderRepository/ }).first().click();

    await expect(page.locator('.dependency-canvas')).toBeVisible();
  });

  test('分頁版面：已經選了一張卡，回地圖再勾路線，一樣切到局部圖', async ({ page }) => {
    const map = page.locator('.dependency-canvas');
    const focusTab = page.getByRole('tab', { name: /局部圖/ });
    const mapTab = page.getByRole('tab', { name: '相依地圖' });

    await page.getByRole('group', { name: '局部圖的位置' }).getByRole('button', { name: '分頁' }).click();
    await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();
    await map.getByRole('button', { name: '打開 Orders 的下一層', exact: true }).click();
    await map.getByRole('button', { name: '在局部圖打開 OrderAudit' }).click();
    await expect(focusTab).toHaveAttribute('aria-selected', 'true');
    await mapTab.click();
    await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: '路徑' }).click();
    await checkFirstRoute(page);

    await expect(focusTab).toHaveAttribute('aria-selected', 'true');
  });

  test('資料庫關聯圖：滑過一條線，只亮這條線和它兩端的欄位；移開就恢復', async ({ page }) => {
    await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: '資料庫' }).click();
    await page.locator('.table-row', { hasText: 'order_items' }).click();
    await page.getByRole('tab', { name: '關聯圖' }).click();

    const relations = page.locator('.schema-pane .relation');
    const litRows = page.locator('.schema-pane li.on-relation .label');

    await expect(relations).toHaveCount(2);
    await expect(page.locator('.schema-pane .relation.lit')).toHaveCount(0);
    await page.locator('.schema-pane li', { hasText: 'order_id' }).first().hover();
    await expect(page.locator('.schema-pane .relation.lit')).toHaveCount(1);
    await expect(litRows).toHaveText(['id', 'order_id'], { useInnerText: true });

    const hit = await page.locator('.schema-pane .line-hit').first().evaluate((element) => {
      const line = element as SVGPathElement;
      const point = line.getPointAtLength(line.getTotalLength() - 40).matrixTransform(line.getScreenCTM() ?? undefined);

      return { x: point.x, y: point.y };
    });

    await page.mouse.move(hit.x, hit.y);
    await expect(page.locator('.schema-pane .relation.lit')).toHaveCount(1);
    await expect(page.locator('.schema-pane .relation.faded')).toHaveCount(1);
    await expect(litRows).toHaveCount(2);
    await page.locator('.schema-pane .title-wrap').hover();
    await expect(page.locator('.schema-pane .relation.lit')).toHaveCount(0);
  });

  test('左邊清單很長時整頁不能捲；滾輪指著圖是縮放、指著清單是捲動', async ({ page }) => {
    const zoom = page.getByRole('group', { name: '縮放' });

    await page.setViewportSize({ width: 1280, height: 420 });
    await expect(page.locator('.entry-catalog')).toContainText('PUT /orders/{id}');
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);

    const before = await zoom.innerText();

    await page.locator('.entry-catalog').hover();
    await page.mouse.wheel(0, 200);
    await expect.poll(() => page.locator('.entry-catalog').evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    expect(await zoom.innerText()).toBe(before);

    await page.locator('.dependency-canvas .vue-flow__pane').hover();
    await page.mouse.wheel(0, -200);
    await expect.poll(() => zoom.innerText()).not.toBe(before);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});
