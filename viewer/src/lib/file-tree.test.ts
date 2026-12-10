import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import mockText from '../../demo/mock-extensions.json?raw';
import { buildFileTree, filterFileTree, type TreeFolder } from './file-tree';
import { parseReport } from './parse-report';
import { mergeSignatureChanges, type ReviewChange } from './review-changes';
import { importInLocale } from '../test/import-in-locale';

const report = parseReport(JSON.stringify({ ...JSON.parse(demoText), ...JSON.parse(mockText) }));
const changes = mergeSignatureChanges(report);
const tree = buildFileTree(report, changes);
const findFolder = (folders: readonly TreeFolder[], name: string): TreeFolder | undefined =>
  folders.find((folder) => folder.name === name) ?? folders.map((folder) => findFolder(folder.folders, name)).find(Boolean);

describe('buildFileTree', () => {
  it('專案在最上層，底下是資料夾、檔案；只有一個子資料夾的層會併成一列', () => {
    expect(tree.map((project) => project.name)).toEqual(['frontend', 'Shop.Api', 'Shop.Jobs']);
    expect(findFolder(tree, 'frontend')?.folders.map((folder) => folder.name)).toEqual(['src']);
    expect(findFolder(tree, 'src')?.folders.map((folder) => folder.name)).toEqual(['api', 'checkout', 'customers', 'orders', 'test']);
    expect(findFolder(tree, 'src')?.files.map((file) => file.name)).toEqual(['App.tsx']);
    expect(findFolder(tree, 'Shop.Api')?.folders.map((folder) => folder.name)).toEqual(['Checkout', 'Customers', 'Dapper', 'Orders']);
  });

  it('檔案標出新增、修改、刪除，資料夾數底下有幾個改動的檔案', () => {
    const orders = findFolder(findFolder(tree, 'Shop.Api')?.folders ?? [], 'Orders');

    expect(orders?.files.find((file) => file.name === 'OrderAudit.cs')?.tone).toBe('added');
    expect(orders?.files.find((file) => file.name === 'OrderRepository.cs')?.tone).toBe('modified');
    expect(orders?.files.find((file) => file.name === 'ShopQuery.cs')?.tone).toBeUndefined();
    expect(orders?.changedCount).toBe(3);
    expect(findFolder(tree, 'Shop.Api')?.changedCount).toBe(3);
    expect(findFolder(tree, 'frontend')?.changedCount).toBe(1);
  });

  it('只看有改動的：拿掉沒改動的檔案和整個沒改動的資料夾', () => {
    const changed = filterFileTree(tree, true);

    expect(changed.map((project) => project.name)).toEqual(['frontend', 'Shop.Api']);
    expect(findFolder(changed, 'src')?.folders.map((folder) => folder.name)).toEqual(['orders']);
    expect(findFolder(changed, 'orders')?.files.map((file) => file.name)).toEqual(['OrderForm.tsx']);
    expect(filterFileTree(tree, false)).toEqual(tree);
  });
});

describe('切換語言', () => {
  const listKeys = (folders: readonly TreeFolder[]): string[] => folders.flatMap((folder) => [folder.key, ...listKeys(folder.folders)]);
  const strayChange: ReviewChange = { key: 'stray', symbolIds: [], name: 'build', kind: 'body', location: { path: 'scripts/release/build.mjs', start_line: 1, end_line: 2 }, entrypoints: [], tables: [] };

  it('「其他」和底下資料夾的 key 不跟著語言變，展開狀態換了語言還對得上', async () => {
    const chinese = buildFileTree(report, [...changes, strayChange]);
    const english = await importInLocale('en', () => import('./file-tree'));
    const translated = english.buildFileTree(report, [...changes, strayChange]);

    expect([chinese.at(-1)?.name, translated.at(-1)?.name]).toEqual(['其他', 'Other']);
    expect(listKeys(translated)).toEqual(listKeys(chinese));
  });
});
