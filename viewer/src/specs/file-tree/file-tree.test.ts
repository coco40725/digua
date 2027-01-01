import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import { buildFileTree, filterFileTree, type TreeFolder } from '../../filter/file-tree';
import { parseViewData } from '../../view-data/parse-view-data';
import { listReviewChanges, type ReviewChange } from '../../view-data/review-changes';
import { importInLocale } from '../../test/import-in-locale';

const report = parseViewData(demoText);
const changes = listReviewChanges(report);
const tree = buildFileTree(report, changes);
const findFolder = (folders: readonly TreeFolder[], name: string): TreeFolder | undefined =>
  folders.find((folder) => folder.name === name) ?? folders.map((folder) => findFolder(folder.folders, name)).find(Boolean);

const listKeys = (folders: readonly TreeFolder[]): string[] => folders.flatMap((folder) => [folder.key, ...listKeys(folder.folders)]);
const strayChange: ReviewChange = { key: 'stray', symbolIds: [], name: 'build', kind: 'body', location: { path: 'scripts/release/build.mjs', start_line: 1, end_line: 2 }, entrypoints: [], tables: [] };

describe('功能：檔案樹', () => {
  describe('規則：檔案照專案、資料夾、檔案一層層列，只有一個子資料夾的併成一列', () => {
    it('一路只有一個子資料夾的路徑寫在同一列', () => {
      expect(tree.map((project) => project.name)).toEqual(['frontend', 'Shop.Api']);
      expect(findFolder(tree, 'frontend')?.folders.map((folder) => folder.name)).toEqual(['src']);
      expect(findFolder(tree, 'src')?.folders.map((folder) => folder.name)).toEqual(['api', 'checkout', 'customers', 'orders', 'test']);
      expect(findFolder(tree, 'src')?.files.map((file) => file.name)).toEqual(['App.tsx']);
      expect(findFolder(tree, 'Shop.Api')?.folders.map((folder) => folder.name)).toEqual(['Checkout', 'Customers', 'Dapper', 'Data', 'GraphQL', 'Orders', 'Stubs']);
    });
  });

  describe('規則：檔案標出新增、修改、刪除，資料夾寫出底下有幾個改動的檔案', () => {
    it('改到的檔案標出改動種類，上層資料夾寫數量', () => {
      const orders = findFolder(findFolder(tree, 'Shop.Api')?.folders ?? [], 'Orders');

      expect(orders?.files.find((file) => file.name === 'OrderAudit.cs')?.tone).toBe('added');
      expect(orders?.files.find((file) => file.name === 'OrderRepository.cs')?.tone).toBe('modified');
      expect(orders?.files.find((file) => file.name === 'ShopQuery.cs')?.tone).toBeUndefined();
      expect(orders?.changedCount).toBe(3);
      expect(findFolder(tree, 'Shop.Api')?.changedCount).toBe(3);
      expect(findFolder(tree, 'frontend')?.changedCount).toBe(1);
    });
  });

  describe('規則：可以只看有改動的檔案', () => {
    it('沒改動的檔案和整個沒改動的資料夾都拿掉', () => {
      const changed = filterFileTree(tree, true);

      expect(changed.map((project) => project.name)).toEqual(['frontend', 'Shop.Api']);
      expect(findFolder(changed, 'src')?.folders.map((folder) => folder.name)).toEqual(['orders']);
      expect(findFolder(changed, 'orders')?.files.map((file) => file.name)).toEqual(['OrderForm.tsx']);
      expect(filterFileTree(tree, false)).toEqual(tree);
    });
  });

  describe('規則：換畫面語言，展開的資料夾不會收起來', () => {
    it('中文切成英文，「其他」底下展開的資料夾還是開的', async () => {
      const chinese = buildFileTree(report, [...changes, strayChange]);
      const english = await importInLocale('en', () => import('../../filter/file-tree'));
      const translated = english.buildFileTree(report, [...changes, strayChange]);

      expect([chinese.at(-1)?.name, translated.at(-1)?.name]).toEqual(['其他', 'Other']);
      expect(listKeys(translated)).toEqual(listKeys(chinese));
    });
  });
});
