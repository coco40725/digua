import { describe, expect, it } from 'vitest';
import { createFlatGroups, createViewData } from '../../test/view-data-fixtures';
import type { SystemProject } from '../../view-data/architecture';
import { mapClassImplementations } from '../../view-data/class-implementations';
import { mapClassLineage } from '../../view-data/class-lineage';

const store = 'ts:src/engine/localDraftStore.ts';
const record = 'ts:src/record/recordLocalDraft.ts';
const patrol = 'ts:src/patrol/patrolParts.ts';
const storage = 'ts:src/engine/localUnsavedStorage.ts';
const makeClass = (key: string, members: string[], uses: unknown[] = []) => ({ key, name: key.split('/').at(-1), path: key.slice(3), members, uses });
const projects = [
  {
    name: 'src', path: 'src', region: 'frontend', modules: [{ name: 'src', classes: [
      makeClass(store, ['LocalUnsavedAccess.readCellValue', 'LocalUnsavedAccess.copyWithCellValue'], [
        { target: `class:${record}`, kind: 'implements', member: 'LocalUnsavedAccess.readCellValue', target_member: 'recordAccess.readCellValue' },
        { target: `class:${record}`, kind: 'implements', member: 'LocalUnsavedAccess.copyWithCellValue', target_member: 'recordAccess.copyWithCellValue' },
        { target: `class:${patrol}`, kind: 'implements', member: 'LocalUnsavedAccess.readCellValue', target_member: 'readPatrolCell' },
        { target: `class:${storage}`, kind: 'implements', member: 'LocalUnsavedAccess.readCellValue', target_member: 'createLocalUnsavedStorage', structural: true },
      ]),
      makeClass(storage, ['createLocalUnsavedStorage']),
      makeClass(record, ['recordAccess.readCellValue', 'recordAccess.copyWithCellValue']),
      makeClass(patrol, ['readPatrolCell']),
    ] }],
  },
  {
    name: 'Shop.Core', path: 'Shop.Core', region: 'backend', modules: [{ name: 'Shop.Core', classes: [
      makeClass('cs:Shop.Core.IHandler', ['Execute'], [{ target: 'class:cs:Shop.Core.SaveHandler', kind: 'implements', member: 'Execute', target_member: 'Execute' }]),
      makeClass('cs:Shop.Core.SaveHandler', ['Execute']),
    ] }],
  },
] as unknown as SystemProject[];
const report = createViewData({ architecture: { map: { projects, links: [] }, groups: createFlatGroups(projects), lineage: { [record]: { implements: [store] }, 'cs:Shop.Core.SaveHandler': { implements: ['cs:Shop.Core.IHandler'] } } } } as never);

describe('功能：局部圖', () => {
  describe('規則：類別寫出它實作什麼介面，線上寫「實作」', () => {
    it('TypeScript 類別寫 implements 哪個介面，介面寫「implemented in 2 files」', () => {
      const lineage = mapClassLineage(report);

      expect(lineage.get(record)).toBe('implements LocalUnsavedAccess');
      expect(lineage.get(store)).toBe('LocalUnsavedAccess implemented in 2 files');
    });

    it('C# 類別寫 implements 和介面名', () => {
      expect(mapClassLineage(report).get('cs:Shop.Core.SaveHandler')).toBe('implements IHandler');
    });

    it('方法那一列寫出它實作的介面方法', () => {
      const notes = mapClassImplementations(report).noteByMember;

      expect(notes.get(`${record}#recordAccess.readCellValue`)).toBe('implements LocalUnsavedAccess.readCellValue');
      expect(notes.get(`${patrol}#readPatrolCell`)).toBe('implements LocalUnsavedAccess.readCellValue');
      expect(notes.get('cs:Shop.Core.SaveHandler#Execute')).toBe('implements IHandler.Execute');
    });

    it('用物件填進介面的不算實作，卡片和方法都不寫', () => {
      expect(mapClassLineage(report).has(storage)).toBe(false);
      expect(mapClassImplementations(report).noteByMember.has(`${storage}#createLocalUnsavedStorage`)).toBe(false);
    });
  });
});
