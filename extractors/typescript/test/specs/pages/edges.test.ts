import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { findEdge } from '../../fixture-snapshot.ts';

describe('功能：找出頁面', () => {
  describe('規則：延遲載入的頁面，會連到實際畫出來的元件', () => {
    test('`React.lazy` 載入報表頁，連到那個檔案的預設匯出', () => {
      assert.equal(findEdge('ts:react-app/src/App.tsx:ReportsPage', 'ts:react-app/src/reports/ReportsPage.tsx:default')?.kind, 'renders');
    });
  });
});
