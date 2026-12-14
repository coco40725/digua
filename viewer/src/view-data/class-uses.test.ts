import { describe, expect, it } from 'vitest';
import { isArchitectureTestName } from './class-uses';

describe('認架構測試', () => {
  it('檔名要有完整的 architecture、layer、boundary、dependency 這類字，Search、Guard 不算', () => {
    const names = ['insightArchitecture.test.ts', 'graphRules.test.ts', 'LayerBoundaryTests.cs', 'ArchTests.cs', 'peopleSearch.test.tsx', 'ReportSearchServiceTests.cs', 'numberGuard.test.ts', 'ElasticsearchTests.cs'];

    expect(names.filter(isArchitectureTestName)).toEqual(['insightArchitecture.test.ts', 'graphRules.test.ts', 'LayerBoundaryTests.cs', 'ArchTests.cs']);
  });
});
