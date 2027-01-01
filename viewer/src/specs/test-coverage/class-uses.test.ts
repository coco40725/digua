import { describe, expect, it } from 'vitest';
import { isArchitectureTestName } from '../../view-data/class-uses';

describe('功能：測試覆蓋', () => {
  describe('規則：檔名看得出是檢查架構的測試，才當成架構測試', () => {
    it('檔名有 architecture、layer、boundary、dependency 才算，`Search`、`Guard` 不算', () => {
      const names = ['insightArchitecture.test.ts', 'graphRules.test.ts', 'LayerBoundaryTests.cs', 'ArchTests.cs', 'peopleSearch.test.tsx', 'ReportSearchServiceTests.cs', 'numberGuard.test.ts', 'ElasticsearchTests.cs'];

      expect(names.filter(isArchitectureTestName)).toEqual(['insightArchitecture.test.ts', 'graphRules.test.ts', 'LayerBoundaryTests.cs', 'ArchTests.cs']);
    });

    it('`BoundaryTests.cs`、`ModuleBoundaryTests.cs` 算；月結邊界、`ErrorBoundary`、浮動層的測試不算', () => {
      const names = ['BoundaryTests.cs', 'ModuleBoundaryTests.cs', 'systemBoundaries.test.ts', 'MonthCloseBoundaryTests.cs', 'ErrorBoundary.test.tsx', 'useFloatingLayer.test.tsx'];

      expect(names.filter(isArchitectureTestName)).toEqual(['BoundaryTests.cs', 'ModuleBoundaryTests.cs', 'systemBoundaries.test.ts']);
    });
  });
});
