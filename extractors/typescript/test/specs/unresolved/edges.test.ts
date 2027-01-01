import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadFixtureSnapshot } from '../../fixture-snapshot.ts';

describe('功能：讀不到的地方照實寫出來', () => {
  describe('規則：呼叫到專案裡不存在的檔案會標出來，外部套件不會', () => {
    test('編輯頁 import 了不存在的檔案，記下是哪個函式、哪個路徑', () => {
      const unresolved = loadFixtureSnapshot().unresolved.find((entry) => entry.reason === 'unresolved-symbol');

      assert.equal(unresolved?.detail, "archive from '../api/missing'");
    });

    test('呼叫 `@apollo/client` 不算讀不到', () => {
      const packageCalls = loadFixtureSnapshot().unresolved.filter((entry) => entry.detail?.includes('@apollo/client'));

      assert.deepEqual(packageCalls, []);
    });
  });
});
