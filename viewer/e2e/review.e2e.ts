import { expect, test } from './support/fixtures';

test.describe('MR 審核', () => {
  test.beforeEach(async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await expect(page.locator('.canvas-header .caption')).toHaveText('/orders/:id/edit 會走到 6 個改動，寫入 3 張表');
  });

  test('只看改動時，標題算到的表也畫在資料庫區，不會寫沒碰到資料表', async ({ page }) => {
    await expect(page.getByRole('button', { name: '只看改動' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('沒碰到資料表')).toHaveCount(0);
    await expect(page.locator('.vue-flow__node').filter({ has: page.locator('.kind-word', { hasText: /^table$/ }) })).not.toHaveCount(0);
  });

  test('一打開，畫面裡就看得到改動的方法，不是一片空的區塊框', async ({ page }) => {
    await page.waitForTimeout(800);

    const pane = await page.locator('.vue-flow').first().boundingBox();
    const changedRows = await page.locator('.vue-flow__node li.modified').evaluateAll((methodRows) => methodRows.map((row) => row.getBoundingClientRect()).map((box) => ({ left: box.left, top: box.top })));
    const inView = changedRows.filter((box) => pane !== null && box.left >= pane.x && box.left <= pane.x + pane.width && box.top >= pane.y && box.top <= pane.y + pane.height);

    expect(inView.length).toBeGreaterThan(0);
  });

  test('切到全部卡片會多出沒改動的卡，切回來照樣', async ({ page }) => {
    const cards = page.locator('.vue-flow__node');
    await expect(cards.first()).toBeVisible();
    await page.waitForTimeout(500);

    const changedOnly = await cards.count();

    await page.getByRole('button', { name: '全部卡片' }).click();
    await expect.poll(() => cards.count()).toBeGreaterThan(changedOnly);
    await page.getByRole('button', { name: '只看改動' }).click();
    await expect.poll(() => cards.count()).toBe(changedOnly);
  });

  test('點一個改到的方法，畫出它的上下游，左邊列出選取和鄰居', async ({ page }) => {
    await page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first().dispatchEvent('click');
    await expect(page.locator('.vue-flow__edge.animated')).not.toHaveCount(0);
    await expect(page.getByText('選取的卡片與方法')).toBeVisible();
    await expect(page.getByRole('region', { name: /^上游/ })).toContainText('ShopMutation');
    await expect(page.getByRole('region', { name: /^下游/ })).toContainText('IOrderRepository');
    await expect(page.locator('.status-bar')).toContainText('UpdateAsync');
  });

  test('方法的細節有簽章、這次的 diff，原始碼連結寫出 GitLab', async ({ page }) => {
    const row = page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first();

    await row.locator('button[aria-label="看細節"]').dispatchEvent('click');
    await expect(page.getByRole('heading', { name: 'UpdateAsync' })).toBeVisible();
    await expect(page.getByText('這次的 diff')).toBeVisible();
    await expect(page.getByRole('link', { name: /在 GitLab 打開/ })).toBeVisible();
  });

  test('切換受影響的頁面，標題換成那個頁面', async ({ page }) => {
    await page.getByRole('button', { name: /^\/checkout/ }).click();
    await expect(page.locator('.canvas-header .caption')).toContainText('/checkout');
  });

  test('按 Esc 取消所有選取，左邊選取清單清空', async ({ page }) => {
    await page.locator('.vue-flow__node li.modified').filter({ hasText: 'UpdateAsync' }).first().dispatchEvent('click');
    await expect(page.getByText('選取的卡片與方法')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.vue-flow__edge.animated')).toHaveCount(0);
    await expect(page.getByText('點畫布上的卡片或方法，就會列在這裡')).toBeVisible();
  });

  test('選取可以只看下游、只看上游或隱藏，畫出的線跟著變', async ({ page }) => {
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

  test('檔案側欄列出改到的檔案', async ({ page }) => {
    await page.getByRole('button', { name: '檔案' }).click();
    await expect(page.getByRole('tree', { name: '專案檔案' })).toContainText('OrderService');
  });

  test('資料表的細節列出這次 MR 碰到它的地方', async ({ page }) => {
    const table = page.locator('.vue-flow__node').filter({ has: page.locator('.kind-word', { hasText: /^table$/ }) }).filter({ hasText: 'shop.order_audit' }).first();

    await table.locator('button[aria-label="看細節"]').first().dispatchEvent('click');
    await expect(page.getByRole('heading', { name: 'shop.order_audit' })).toBeVisible();
    await expect(page.getByText('這次 MR 碰到它的地方')).toBeVisible();
  });

  test('說明視窗打得開，Esc 關掉', async ({ page }) => {
    await page.getByRole('button', { name: '說明' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});
