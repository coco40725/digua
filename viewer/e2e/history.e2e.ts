import { expect, test } from './support/fixtures';

test.describe('功能：網址和上一頁', () => {
  test.describe('規則：每走一步，瀏覽器的上一頁就退一步，下一頁再走回去', () => {
    test('從 Shop.Api 走到 Orders、打開局部圖，按四次上一頁依序退回 MR 審核', async ({ page, demo }) => {
      const map = page.locator('.dependency-canvas');
      const trail = page.getByRole('navigation', { name: '相依地圖的位置' });
      const focusHeading = page.getByRole('heading', { name: '局部圖：OrderAudit' });
      const reviewTab = page.getByRole('tab', { name: 'MR 審核' });

      await page.goto(demo.server.url);
      await expect(page).toHaveURL(/#\/review\/(page|api)/);
      await page.getByRole('tab', { name: '系統架構' }).click();
      await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();
      await map.getByRole('button', { name: '打開 Orders 的下一層', exact: true }).click();
      await map.getByRole('button', { name: '在局部圖打開 OrderAudit' }).click();
      await expect(focusHeading).toBeVisible();

      await page.goBack();
      await expect(focusHeading).toHaveCount(0);
      await expect(trail.locator('[aria-current]')).toHaveText('Orders');
      await page.goBack();
      await expect(trail.locator('[aria-current]')).toHaveText('Shop.Api');
      await page.goBack();
      await expect(trail.locator('[aria-current]')).toHaveText('相依地圖');
      await page.goBack();
      await expect(reviewTab).toHaveAttribute('aria-selected', 'true');

      await page.goForward();
      await page.goForward();
      await expect(trail.locator('[aria-current]')).toHaveText('Shop.Api');
    });

    test('看資料表結構再搜尋 OrderService，上一頁先回資料表，再回相依地圖', async ({ page, demo }) => {
      const trail = page.getByRole('navigation', { name: '相依地圖的位置' });
      const schemaTab = page.getByRole('navigation', { name: '側欄' }).getByRole('button', { name: '資料庫' });

      await page.goto(demo.server.url);
      await page.getByRole('tab', { name: '系統架構' }).click();
      await page.locator('.dependency-canvas').getByRole('button', { name: '看資料表結構', exact: true }).first().click();
      await expect(page).toHaveURL(/schema=/);
      await expect(schemaTab).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.schema-pane')).toBeVisible();
      await page.getByPlaceholder('找檔案、類別或成員…').fill('OrderService');
      await page.keyboard.press('Enter');
      await expect(trail.locator('[aria-current]')).toHaveText('Orders');
      await expect(page).toHaveURL(/card=\d+/);

      await page.goBack();
      await expect(page).not.toHaveURL(/card=/);
      await expect(page).toHaveURL(/schema=/);
      await expect(schemaTab).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.schema-pane')).toBeVisible();
      await page.goBack();
      await expect(page).not.toHaveURL(/schema=/);
      await expect(schemaTab).toHaveAttribute('aria-pressed', 'false');
      await expect(page.locator('.schema-pane')).toHaveCount(0);
      await expect(trail.locator('[aria-current]')).toHaveText('相依地圖');
    });
  });

  test.describe('規則：重新整理或把網址貼到新分頁，會回到同一個位置', () => {
    test('在 Orders 打開 OrderAudit 的局部圖，重新整理、貼到新分頁都看到同一張', async ({ page, demo }) => {
      const trail = page.getByRole('navigation', { name: '相依地圖的位置' });
      const map = page.locator('.dependency-canvas');

      await page.goto(demo.server.url);
      await page.getByRole('tab', { name: '系統架構' }).click();
      await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();
      await map.getByRole('button', { name: '打開 Orders 的下一層', exact: true }).click();
      await map.getByRole('button', { name: '在局部圖打開 OrderAudit' }).click();
      await expect(page).toHaveURL(/#\/architecture\/dependencies\/\d+\?start=\d+\.both&report=[0-9a-z]{7}$/);

      const copied = page.url();

      await page.reload();
      await expect(trail.locator('[aria-current]')).toHaveText('Orders');
      await expect(page.getByRole('heading', { name: '局部圖：OrderAudit' })).toBeVisible();

      const other = await page.context().newPage();

      await other.goto(copied);
      await expect(other.getByRole('heading', { name: '局部圖：OrderAudit' })).toBeVisible();
      await other.close();
    });
  });

  test.describe('規則：別份報告的網址不會亂套，停在最上層', () => {
    test('把網址換成別份報告的，打開停在相依地圖最上層，按上一頁就離開', async ({ page, demo }) => {
      const map = page.locator('.dependency-canvas');
      const trail = page.getByRole('navigation', { name: '相依地圖的位置' });

      await page.goto(demo.server.url);
      await page.getByRole('tab', { name: '系統架構' }).click();
      await map.getByRole('button', { name: '打開 Shop.Api 的下一層', exact: true }).click();
      await map.getByRole('button', { name: '打開 Orders 的下一層', exact: true }).click();
      await expect(page).toHaveURL(/report=[0-9a-z]{7}$/);

      const other = await page.context().newPage();
      const stale = page.url().replace(/report=[0-9a-z]+/, 'report=zzzzzzz');

      await other.goto(stale);
      await expect(other).toHaveURL(/#\/architecture\/dependencies\?report=(?!zzzzzzz)[0-9a-z]{7}$/);
      await expect(other.getByRole('navigation', { name: '相依地圖的位置' }).locator('[aria-current]')).toHaveText('相依地圖');
      await expect(trail.locator('[aria-current]')).toHaveText('Orders');
      await other.goBack();
      await expect(other).toHaveURL('about:blank');
      await other.close();
    });
  });

  test.describe('規則：舊版的網址還打得開', () => {
    test('打開以前的系統地圖網址，換到相依地圖最上層', async ({ page, demo }) => {
      await page.goto(`${demo.server.url}#/architecture/system/backend:Shop.Api?start=both:class:cs:Shop.Api.Orders.OrderAudit`);
      await expect(page).toHaveURL(/#\/architecture\/dependencies\?report=[0-9a-z]{7}$/);
      await expect(page.getByRole('navigation', { name: '相依地圖的位置' }).locator('[aria-current]')).toHaveText('相依地圖');
    });
  });
});
