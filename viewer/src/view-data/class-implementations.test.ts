import { describe, expect, it } from 'vitest';
import { createFlatGroups, createViewData } from '../test/view-data-fixtures';
import type { SystemProject } from './architecture';
import { mapClassImplementations } from './class-implementations';
import { mapClassLineage } from './class-lineage';

const store = 'ts:src/engine/localDraftStore.ts';
const record = 'ts:src/record/recordLocalDraft.ts';
const patrol = 'ts:src/patrol/patrolParts.ts';
const makeClass = (key: string, members: string[], uses: unknown[] = []) => ({ key, name: key.split('/').at(-1), path: key.slice(3), members, uses });
const projects = [
  {
    name: 'src', path: 'src', region: 'frontend', modules: [{ name: 'src', classes: [
      makeClass(store, ['LocalUnsavedAccess.readCellValue', 'LocalUnsavedAccess.copyWithCellValue'], [
        { target: `class:${record}`, kind: 'implements', member: 'LocalUnsavedAccess.readCellValue', target_member: 'recordAccess.readCellValue' },
        { target: `class:${record}`, kind: 'implements', member: 'LocalUnsavedAccess.copyWithCellValue', target_member: 'recordAccess.copyWithCellValue' },
        { target: `class:${patrol}`, kind: 'implements', member: 'LocalUnsavedAccess.readCellValue', target_member: 'readPatrolCell' },
      ]),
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

describe('寫出誰實作誰', () => {
  it('TypeScript 檔案寫出實作的介面型別，介面那一邊寫有幾個檔案實作', () => {
    const lineage = mapClassLineage(report);

    expect(lineage.get(record)).toBe('implements LocalUnsavedAccess');
    expect(lineage.get(store)).toBe('LocalUnsavedAccess implemented in 2 files');
  });

  it('C# 照 core 的 lineage 寫型別名', () => {
    expect(mapClassLineage(report).get('cs:Shop.Core.SaveHandler')).toBe('implements IHandler');
  });

  it('實作的那一列寫出它實作的介面方法', () => {
    const notes = mapClassImplementations(report).noteByMember;

    expect(notes.get(`${record}#recordAccess.readCellValue`)).toBe('implements LocalUnsavedAccess.readCellValue');
    expect(notes.get(`${patrol}#readPatrolCell`)).toBe('implements LocalUnsavedAccess.readCellValue');
    expect(notes.get('cs:Shop.Core.SaveHandler#Execute')).toBe('implements IHandler.Execute');
  });
});
