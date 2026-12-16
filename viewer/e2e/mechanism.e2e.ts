import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { viewerRoot } from './support/paths';
import { expect, test } from './support/fixtures';
import { startServe } from './support/server';

const ORDER_FORM = 'ts:frontend/src/orders/OrderForm.tsx:OrderForm';
const USE_ORDER = 'ts:frontend/src/orders/useOrder.ts:useOrder';
const USE_UPDATE_ORDER = 'ts:frontend/src/orders/useUpdateOrder.ts:useUpdateOrder';
const DEMO_CHANNEL_TOUCHES = [
  { from: ORDER_FORM, kind: 'storage', 'op': 'write', api: 'localStorage.setItem', channel: 'localStorage:shop.order.draft', key_source: 'literal' },
  { from: USE_ORDER, kind: 'connectivity', 'op': 'listen', api: 'Window.addEventListener', channel: 'event:online', key_source: 'literal', handlers: [USE_UPDATE_ORDER] },
];

function writeDemoWithChannels(folder: string): void {
  const report = JSON.parse(readFileSync(path.join(viewerRoot, 'demo/report.json'), 'utf8')) as Record<string, unknown>;

  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'view-data.json'), JSON.stringify({ ...report, channel_touches: DEMO_CHANNEL_TOUCHES }));
}

test.describe('機制', () => {
  test('demo 沒有通道時，路徑分頁不出現機制', async ({ page, demo }) => {
    await page.goto(demo.server.url);
    await page.getByRole('tab', { name: '系統架構' }).click();
    await expect(page.getByPlaceholder('找入口，或輸入表名')).toBeVisible();
    await expect(page.getByRole('region', { name: '機制' })).toHaveCount(0);
  });

  test('勾一個通道，局部圖畫出通道卡和寫進去的程式，入口卡可以改在路徑打開', async ({ page, workspace }) => {
    const folder = path.join(workspace.root, 'report');

    writeDemoWithChannels(folder);

    const server = await startServe(['--report', folder], workspace.env);

    try {
      await page.goto(server.url);
      await page.getByRole('tab', { name: '系統架構' }).click();

      const mechanisms = page.getByRole('region', { name: '機制' });

      await expect(mechanisms).toContainText('儲存');
      await mechanisms.getByRole('checkbox', { name: /localStorage:shop\.order\.draft/ }).check();
      await expect(page.getByRole('heading', { name: '機制：localStorage:shop.order.draft' })).toBeVisible();
      await expect(page.locator('.vue-flow__node', { hasText: 'write OrderForm' }).first()).toBeVisible();
      await expect(page.locator('.vue-flow__node', { hasText: 'EditOrderPage' }).first()).toBeVisible();

      await page.locator('.vue-flow__node').getByRole('button', { name: '在路徑打開' }).first().click();
      await expect(page.getByText(/^路線：\d+ 條/)).toBeVisible();
      await expect(mechanisms.getByRole('checkbox', { name: /localStorage:shop\.order\.draft/ })).not.toBeChecked();
    } finally {
      server.stop();
    }
  });
});
