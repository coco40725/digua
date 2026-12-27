import { expect, test } from './support/fixtures';

test.describe('瀏覽器的上一頁、下一頁', () => {
  test('相依地圖一層層點進去、打開局部圖，上一頁一層一層退回來，最後回到 MR 審核；下一頁再進去', async ({ page, demo }) => {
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

  test('網址記著目前的位置：重新整理或貼到新分頁都回到同一層、同一張局部圖', async ({ page, demo }) => {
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

  test('別份報告的網址不照號碼走：停在相依地圖最上層，不多一筆', async ({ page, demo }) => {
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

  test('打開資料表結構、定位一張卡各算一步，上一頁依序退回去', async ({ page, demo }) => {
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

  test('舊的系統地圖網址換成相依地圖的最上層，不多一筆', async ({ page, demo }) => {
    await page.goto(`${demo.server.url}#/architecture/system/backend:Shop.Api?start=both:class:cs:Shop.Api.Orders.OrderAudit`);
    await expect(page).toHaveURL(/#\/architecture\/dependencies\?report=[0-9a-z]{7}$/);
    await expect(page.getByRole('navigation', { name: '相依地圖的位置' }).locator('[aria-current]')).toHaveText('相依地圖');
  });
});
