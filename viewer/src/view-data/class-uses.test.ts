import { describe, expect, it } from 'vitest';
import { isArchitectureTestName } from './class-uses';

describe('認架構測試', () => {
  it('layer、boundary 只有開頭是它，或前面接 module、project、import 才算：月結邊界、ErrorBoundary、浮動層不算', () => {
    const names = ['BoundaryTests.cs', 'ModuleBoundaryTests.cs', 'systemBoundaries.test.ts', 'MonthCloseBoundaryTests.cs', 'ErrorBoundary.test.tsx', 'useFloatingLayer.test.tsx'];

    expect(names.filter(isArchitectureTestName)).toEqual(['BoundaryTests.cs', 'ModuleBoundaryTests.cs', 'systemBoundaries.test.ts']);
  });

  it('檔名要有完整的 architecture、layer、boundary、dependency 這類字，Search、Guard 不算', () => {
    const names = ['insightArchitecture.test.ts', 'graphRules.test.ts', 'LayerBoundaryTests.cs', 'ArchTests.cs', 'peopleSearch.test.tsx', 'ReportSearchServiceTests.cs', 'numberGuard.test.ts', 'ElasticsearchTests.cs'];

    expect(names.filter(isArchitectureTestName)).toEqual(['insightArchitecture.test.ts', 'graphRules.test.ts', 'LayerBoundaryTests.cs', 'ArchTests.cs']);
  });
});
