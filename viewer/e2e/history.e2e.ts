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
    await expect(page).toHaveURL(/start=both:class:/);

    const copied = page.url();

    await page.reload();
    await expect(trail.locator('[aria-current]')).toHaveText('Orders');
    await expect(page.getByRole('heading', { name: '局部圖：OrderAudit' })).toBeVisible();

    const other = await page.context().newPage();

    await other.goto(copied);
    await expect(other.getByRole('heading', { name: '局部圖：OrderAudit' })).toBeVisible();
    await other.close();
  });

  test('打開資料表結構、切到系統地圖各算一步，上一頁依序退回去', async ({ page, demo }) => {
    const mapKind = page.getByRole('group', { name: '地圖' });
    const schemaTab = page.getByRole('button', { name: '結構圖' }).or(page.getByRole('tab', { name: '結構圖' }));

    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await page.locator('.dependency-canvas .dep-card.external-group.database').first().click();
    await expect(page).toHaveURL(/schema=/);
    await expect(schemaTab.first()).toBeVisible();
    await mapKind.getByRole('button', { name: '系統地圖' }).click();
    await expect(page).toHaveURL(/#\/architecture\/system\?schema=/);

    await page.goBack();
    await expect(mapKind.getByRole('button', { name: '相依地圖' })).toHaveAttribute('aria-pressed', 'true');
    await page.goBack();
    await expect(page).not.toHaveURL(/schema=/);
    await expect(schemaTab).toHaveCount(0);
  });
});
