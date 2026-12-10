import { describe, expect, it } from 'vitest';
import { isRouteText, splitAtWordBreaks } from './code-text';

describe('isRouteText', () => {
  it('路由、HTTP 方法加路徑、網址算程式碼，類別和檔名不算', () => {
    expect(['/orders/:id/edit', 'PUT /orders/{id}', 'POST https://o1.ingest.sentry.io'].map(isRouteText)).toEqual([true, true, true]);
    expect(['OrderForm.tsx', 'Mutation.updateOrder', '只在前端'].map(isRouteText)).toEqual([false, false, false]);
  });
});

describe('splitAtWordBreaks', () => {
  it('在底線、點、斜線之後和小寫轉大寫的地方切開，接回去跟原文一樣', () => {
    expect(splitAtWordBreaks('form_instance_value')).toEqual(['form_', 'instance_', 'value']);
    expect(splitAtWordBreaks('LoadChangedCellsAsync')).toEqual(['Load', 'Changed', 'Cells', 'Async']);
    expect(splitAtWordBreaks('ImsDbContext.FormCells').join('')).toBe('ImsDbContext.FormCells');
  });
});
