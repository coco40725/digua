import { expect, test } from './support/fixtures';

test.describe('功能：MR 審核的路徑', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await expect(page.locator('.canvas-header .caption')).toHaveText('/orders/:id/edit 會走到 6 個改動，寫入 3 張表');
  });

  test.describe('規則：換到另一個受影響的頁面，畫布標題跟著換', () => {
    test('點 `/checkout`，標題換成 `/checkout`', async ({ page }) => {
      await page.getByRole('button', { name: /^\/checkout/ }).click();
      await expect(page.locator('.canvas-header .caption')).toContainText('/checkout');
    });
  });
});

test.describe('功能：MR 審核的畫布', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await expect(page.locator('.canvas-header .caption')).toHaveText('/orders/:id/edit 會走到 6 個改動，寫入 3 張表');
  });

  test.describe('規則：一打開就看得到改動的方法', () => {
    test('打開示範報告，畫面範圍內就有標成修改的方法', async ({ page }) => {
      await page.waitForTimeout(800);

      const pane = await page.locator('.vue-flow').first().boundingBox();
      const changedRows = await page.locator('.vue-flow__node li.modified').evaluateAll((methodRows) => methodRows.map((row) => row.getBoundingClientRect()).map((box) => ({ left: box.left, top: box.top })));
      const inView = changedRows.filter((box) => pane !== null && box.left >= pane.x && box.left <= pane.x + pane.width && box.top >= pane.y && box.top <= pane.y + pane.height);

      expect(inView.length).toBeGreaterThan(0);
    });
  });

  test.describe('規則：只看改動時，只留改動的卡、路由卡和後端 API 入口', () => {
    test('切到全部卡片會多出沒改動的卡，切回來數量跟原本一樣', async ({ page }) => {
      const cards = page.locator('.vue-flow__node');
      await expect(cards.first()).toBeVisible();
      await page.waitForTimeout(500);

      const changedOnly = await cards.count();

      await page.getByRole('button', { name: '全部卡片' }).click();
      await expect.poll(() => cards.count()).toBeGreaterThan(changedOnly);
      await page.getByRole('button', { name: '只看改動' }).click();
      await expect.poll(() => cards.count()).toBe(changedOnly);
    });
  });

  test.describe('規則：改動走得到的資料表和外部服務，一打開就畫出來', () => {
    test('標題寫碰到幾張表，資料庫區就看得到那些表', async ({ page }) => {
      await expect(page.getByRole('button', { name: '只看改動' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText('沒碰到資料表')).toHaveCount(0);
      await expect(page.locator('.vue-flow__node').filter({ has: page.locator('.kind-word', { hasText: /^table$/ }) })).not.toHaveCount(0);
    });
  });

  test.describe('規則：點一個改動的方法，畫出它的上下游，左邊列出選取和鄰居', () => {
    test('點 `UpdateAsync`，線亮起來，左邊列出它和它的鄰居', async ({ page }) => {
      await page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first().dispatchEvent('click');
      await expect(page.locator('.vue-flow__edge.animated')).not.toHaveCount(0);
      await expect(page.getByText('選取的卡片與方法')).toBeVisible();
      await expect(page.getByRole('region', { name: /^上游/ })).toContainText('ShopMutation');
      await expect(page.getByRole('region', { name: /^下游/ })).toContainText('IOrderRepository');
      await expect(page.locator('.status-bar')).toContainText('UpdateAsync');
    });
  });

  test.describe('規則：按 Esc 取消所有選取', () => {
    test('選了 `UpdateAsync` 再按 Esc，亮的線沒了，左邊清單清空', async ({ page }) => {
      await page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first().dispatchEvent('click');
      await expect(page.getByText('選取的卡片與方法')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('.vue-flow__edge.animated')).toHaveCount(0);
      await expect(page.getByText('點畫布上的卡片或方法，就會列在這裡')).toBeVisible();
    });
  });
});

test.describe('功能：選取和上下游', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await expect(page.locator('.canvas-header .caption')).toHaveText('/orders/:id/edit 會走到 6 個改動，寫入 3 張表');
  });

  test.describe('規則：每個選取可以各自看上游、看下游、看全部或隱藏', () => {
    test('選 `UpdateAsync` 只看下游，線變少；按隱藏全沒了；按全部又回來', async ({ page }) => {
      const lines = page.locator('.vue-flow__edge.animated');

      await page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first().dispatchEvent('click');
      await expect(lines).not.toHaveCount(0);

      const both = await lines.count();
      const picker = page.getByRole('group', { name: 'UpdateAsync · OrderService 的線' });

      await picker.getByRole('button', { name: '下游' }).click();
      await expect.poll(() => lines.count()).toBeLessThan(both);
      await picker.getByRole('button', { name: '隱藏' }).click();
      await expect(lines).toHaveCount(0);
      await picker.getByRole('button', { name: '全部' }).click();
      await expect.poll(() => lines.count()).toBe(both);
    });
  });
});

test.describe('功能：側欄和說明', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await expect(page.locator('.canvas-header .caption')).toHaveText('/orders/:id/edit 會走到 6 個改動，寫入 3 張表');
  });

  test.describe('規則：說明視窗按 Esc 就關', () => {
    test('點「說明」打開視窗，按 Esc 關掉', async ({ page }) => {
      await page.getByRole('button', { name: '說明' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    });
  });
});

test.describe('功能：詳細資料', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await expect(page.locator('.canvas-header .caption')).toHaveText('/orders/:id/edit 會走到 6 個改動，寫入 3 張表');
  });

  test.describe('規則：改動過的方法，細節裡有這次的 diff 和原始碼連結', () => {
    test('打開 `UpdateAsync`，看得到「這次的 diff」和「在 GitLab 打開」', async ({ page }) => {
      const row = page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first();

      await row.locator('button[aria-label="看細節"]').dispatchEvent('click');
      await expect(page.getByRole('heading', { name: 'UpdateAsync' })).toBeVisible();
      await expect(page.getByText('這次的 diff')).toBeVisible();
      await expect(page.getByRole('link', { name: /在 GitLab 打開/ })).toBeVisible();
    });
  });

  test.describe('規則：細節可以拆到另一個視窗，兩邊選的東西一致', () => {
    test('打開 `UpdateAsync` 按「另開視窗」，新視窗也是它；主視窗改選 `shop.order_audit`，新視窗跟著換；按「收回」就關掉', async ({ page }) => {
      const row = page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first();
      const table = page.locator('.vue-flow__node').filter({ has: page.locator('.kind-word', { hasText: /^table$/ }) }).filter({ hasText: 'shop.order_audit' }).first();

      await row.locator('button[aria-label="看細節"]').dispatchEvent('click');

      const [drawer] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: '另開視窗' }).click()]);

      await expect(drawer.getByRole('heading', { name: 'UpdateAsync' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'UpdateAsync' })).toHaveCount(0);
      await table.locator('button[aria-label="看細節"]').first().dispatchEvent('click');
      await expect(drawer.getByRole('heading', { name: 'shop.order_audit' })).toBeVisible();

      const closed = drawer.waitForEvent('close');

      await drawer.locator('.window-button').evaluate((button: HTMLElement) => {
        setTimeout(() => button.click());
      });
      await closed;
      await expect(page.getByRole('heading', { name: 'shop.order_audit' })).toBeVisible();
    });
  });

  test.describe('規則：資料表的細節列出這次 MR 碰到它的地方', () => {
    test('打開 `shop.order_audit`，看得到「這次 MR 碰到它的地方」', async ({ page }) => {
      const table = page.locator('.vue-flow__node').filter({ has: page.locator('.kind-word', { hasText: /^table$/ }) }).filter({ hasText: 'shop.order_audit' }).first();

      await table.locator('button[aria-label="看細節"]').first().dispatchEvent('click');
      await expect(page.getByRole('heading', { name: 'shop.order_audit' })).toBeVisible();
      await expect(page.getByText('這次 MR 碰到它的地方')).toBeVisible();
    });
  });
});

test.describe('功能：檔案樹', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await expect(page.locator('.canvas-header .caption')).toHaveText('/orders/:id/edit 會走到 6 個改動，寫入 3 張表');
  });

  test.describe('規則：檔案標出新增、修改、刪除，資料夾寫出底下有幾個改動的檔案', () => {
    test('打開示範報告的檔案側欄，看得到 `OrderService`', async ({ page }) => {
      await page.getByRole('button', { name: '檔案' }).click();
      await expect(page.getByRole('tree', { name: '專案檔案' })).toContainText('OrderService');
    });
  });
});
