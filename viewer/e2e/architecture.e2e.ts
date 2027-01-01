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

test.describe('功能：相依地圖', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test.describe('規則：打開系統架構先看到相依地圖，前端在左、後端在右，資料庫和外部服務在下面', () => {
    test('示範報告打開後，`orders` 在 `Shop.Api` 左邊，前端有自己的框，線上沒有數字', async ({ page }) => {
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
  });

  test.describe('規則：一層一層往下看，路徑列可以回到上面任何一層', () => {
    test('點專案、點 namespace、點類別，最後打開局部圖；按路徑列回到最上層', async ({ page }) => {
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
  });

  test.describe('規則：點卡片只亮它的連線，按卡片右側的按鈕才往下一層', () => {
    test('點 `Shop.Api`，它的線亮、其他變淡，還留在最上層；再點一次取消', async ({ page }) => {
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
  });

  test.describe('規則：展開一層後，外面的單元收成上下兩條，卡上寫出跟外面誰相連', () => {
    test('打開 `Shop.Api`，外面的單元變成上下的長條；點長條上的名字，相連的卡跟著亮', async ({ page }) => {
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
  });

  test.describe('規則：資料夾卡寫出裡面有哪些種類、各幾張', () => {
    test('展開後 `Orders` 寫成 `Orders/`，下面寫「6 class · 1 interface」；最上層照舊', async ({ page }) => {
      const map = page.locator('.dependency-canvas');

      await expect(map.locator('.dep-card').first()).toBeVisible();
      await expect(map.locator('.dep-card .kinds')).toHaveCount(0);
      await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();

      const orders = map.getByRole('button', { name: '標出 Orders 的連線', exact: true });

      await expect(orders.locator('.title')).toHaveText('Orders/');
      await expect(orders.locator('.kinds')).toHaveText('6 class · 1 interface');
    });
  });
});

test.describe('功能：入口清單和路線', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test.describe('規則：可以用入口名字或碰到的表找', () => {
    test('清單分頁面和 API 兩區，打 `order_audit`，只留下碰到那張表的入口', async ({ page }) => {
      const catalog = page.locator('.entry-catalog');

      await expect(catalog).toContainText('頁面');
      await expect(catalog).toContainText('PUT /orders/{id}');
      await page.getByPlaceholder('找入口，或輸入表名').fill('order_audit');
      await expect(catalog).toContainText('PUT /orders/{id}');
      await expect(catalog).not.toContainText('Query.order');
    });
  });

  test.describe('規則：勾一條路線，照頁面、API、後端、資料由左到右排成四欄', () => {
    test('勾一條路線，右邊滑出局部圖，走到 `shop.order_audit`', async ({ page }) => {
      await checkFirstRoute(page);
      await expect(page.getByText(/^路線：1 條/)).toBeVisible();
      await expect(page.locator('.vue-flow__node', { hasText: 'shop.order_audit' }).first()).toBeVisible();
      await expect(page.locator('.vue-flow__edge.animated')).not.toHaveCount(0);
    });
  });

  test.describe('規則：後端中間的步驟可以展開看，再點一次收起來', () => {
    test('點開後中間的方法都出現，再點一次收回去', async ({ page }) => {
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
  });

  test.describe('規則：分頁版面勾了路線，自動切到局部圖，分頁寫出幾條', () => {
    test('勾一條，切到局部圖，分頁標 1；點相依地圖分頁就切回來', async ({ page }) => {
      const focusTab = page.getByRole('tab', { name: /局部圖/ });
      const mapTab = page.getByRole('tab', { name: '相依地圖' });

      await page.getByRole('group', { name: '局部圖的位置' }).getByRole('button', { name: '分頁' }).click();
      await checkFirstRoute(page);
      await expect(focusTab).toHaveAttribute('aria-selected', 'true');
      await expect(focusTab).toContainText('1');
      await mapTab.click();
      await expect(mapTab).toHaveAttribute('aria-selected', 'true');
    });

    test('先選了一張卡再勾路線，一樣切過去', async ({ page }) => {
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
  });
});

test.describe('功能：局部圖', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test.describe('規則：類別寫出它實作什麼介面，線上寫「實作」', () => {
    test('類別卡寫 implements，方法那一列寫實作哪個方法，介面到實作的線寫「實作」', async ({ page }) => {
      await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderRepository');
      await page.keyboard.press('Enter');
      await page.locator('.dependency-canvas').getByRole('button', { name: '在局部圖打開 OrderRepository' }).click();
      await expect(page.getByText(/implements IOrderRepository$/)).toBeVisible();
      await expect(page.getByText(/^implements IOrderRepository\.\w+/).first()).toBeVisible();
      await expect(page.locator('.vue-flow__edge.edge-implements')).not.toHaveCount(0);
    });
  });

  test.describe('規則：收起側欄不會關掉局部圖', () => {
    test('分頁版面打開局部圖再收側欄，局部圖還在', async ({ page }) => {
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
  });
});

test.describe('功能：選取和上下游', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test.describe('規則：選取的定位會跳到那張卡所在的層', () => {
    test('按 `OrderAudit` 的定位，地圖跳到 `Orders` 那一層並標出它；按上一頁回到原本那層', async ({ page }) => {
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
  });
});

test.describe('功能：搜尋', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test.describe('規則：選了搜尋結果，相依地圖跳到那一層並標出那張卡', () => {
    test('搜 `OrderRepository` 按 Enter，地圖跳到 `Orders` 並標出它', async ({ page }) => {
      const map = page.locator('.dependency-canvas');
      const trail = page.getByRole('navigation', { name: '相依地圖的位置' });

      await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderRepository');
      await page.keyboard.press('Enter');
      await expect(trail.locator('[aria-current]')).toHaveText('Orders');
      await expect(map.locator('.dep-card.located')).toHaveAccessibleName('標出 OrderRepository 的連線');
      await expect(page).toHaveURL(/#\/architecture\/dependencies\/\d+\?card=\d+&report=[0-9a-z]{7}$/);
      await expect(page.getByRole('button', { name: '全部展開' })).toHaveCount(0);
    });
  });
});

test.describe('功能：資料庫關聯圖', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test.describe('規則：滑過一條線或一個欄位，只亮有關的線和欄位', () => {
    test('滑過 `order_id` 只亮一條線和兩端欄位，移開就恢復', async ({ page }) => {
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
  });
});

test.describe('功能：側欄和說明', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test.describe('規則：打開資料庫或檢核時，側欄換成那一格；關掉就回到原本的分頁', () => {
    test('在檢核點「路徑」，檢核清單消失，看到相依地圖', async ({ page }) => {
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
  });

  test.describe('規則：整頁不能捲，滾輪指著清單就捲清單，指著圖就縮放', () => {
    test('視窗只有 420 高，滾清單時圖不動，滾圖時整頁不動', async ({ page }) => {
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
});

test.describe('功能：詳細資料', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test.describe('規則：從方法看細節只看那個方法，看完整檔案才換成整個檔案', () => {
    test('點方法列的看細節，標題是那個方法；按「看完整檔案」換成整個檔案', async ({ page }) => {
      await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderRepository');
      await page.keyboard.press('Enter');
      await page.locator('.dependency-canvas').getByRole('button', { name: '在局部圖打開 OrderRepository' }).click();

      const row = page.locator('.vue-flow__node li', { hasText: /^.*SaveAsync/ }).first();

      await row.getByRole('button', { name: '看細節' }).dispatchEvent('click');
      await expect(page.locator('.detail-header h2')).toHaveText(/SaveAsync/);
      await page.locator('.detail-header').getByRole('button', { name: '看完整檔案' }).click();
      await expect(page.locator('.detail-header h2')).toHaveText('OrderRepository');
    });
  });

  test.describe('規則：地圖卡片上的詳細資料按鈕在右邊打開面板，不動局部圖', () => {
    test('按類別卡的詳細資料，右邊出現面板，局部圖沒有多出這張卡', async ({ page }) => {
      const map = page.locator('.dependency-canvas');
      const trail = page.getByRole('navigation', { name: '相依地圖的位置' });

      await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();
      await map.getByRole('button', { name: '打開 Orders 的下一層', exact: true }).click();
      await map.locator('.dep-card', { hasText: 'OrderAudit' }).getByRole('button', { name: '看細節' }).click();
      await expect(page.locator('.side-drawer .content')).toContainText('OrderAudit');
      await expect(page.getByRole('heading', { name: '局部圖：OrderAudit' })).toHaveCount(0);
      await expect(trail.locator('[aria-current]')).toHaveText('Orders');
    });
  });
});

test.describe('功能：檢核總覽', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
  });

  test.describe('規則：在檢核裡搜尋類別或點檔案，回到相依地圖', () => {
    test('搜 `OrderRepository` 按 Enter，切回地圖並標出它', async ({ page }) => {
      await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: /檢核/ }).click();
      await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderRepository');
      await page.keyboard.press('Enter');

      await expect(page.locator('.dependency-canvas')).toBeVisible();
      await expect(page.locator('.dependency-canvas .dep-card.located')).toHaveAccessibleName('標出 OrderRepository 的連線');
    });

    test('點檔案樹裡的 `OrderRepository`，切回地圖', async ({ page }) => {
      const tree = page.getByRole('tree', { name: '專案檔案' });

      await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: /檢核/ }).click();
      await page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: '檔案' }).click();
      await expandUntilFile(tree, /OrderRepository/);
      await tree.getByRole('button', { name: /OrderRepository/ }).first().click();

      await expect(page.locator('.dependency-canvas')).toBeVisible();
    });
  });

  test.describe('規則：選了哪一項檢核，切到別的畫面再回來還在', () => {
    test('選「沒有測試引用的類別」，切到導覽再回來，還是這一項', async ({ page }) => {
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
  });
});
