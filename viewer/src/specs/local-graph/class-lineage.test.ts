import { describe, expect, it } from 'vitest';
import type { ViewData } from '../../view-data/view-data';
import { mapClassLineage } from '../../view-data/class-lineage';

describe('功能：局部圖', () => {
  describe('規則：類別寫出它實作什麼介面，線上寫「實作」', () => {
    it('繼承寫在實作前面，同名的只寫一次', () => {
      const report = {
        architecture: {
          map: { projects: [], links: [] },
          lineage: {
            'cs:Repositories.Mcp.Handlers.UpdateHandler': { extends: ['cs:Repositories.Mcp.McpOperationHandler`1'], implements: ['cs:A.IDisposable', 'cs:B.IDisposable'] },
            'cs:Repositories.Mcp.McpOperationHandler`1': { implements: ['cs:Repositories.Mcp.IMcpOperationHandler'] },
          },
        },
      } as unknown as ViewData;
      const lineage = mapClassLineage(report);

      expect(lineage.get('cs:Repositories.Mcp.Handlers.UpdateHandler')).toBe('extends McpOperationHandler<T> · implements IDisposable');
      expect(lineage.get('cs:Repositories.Mcp.McpOperationHandler`1')).toBe('implements IMcpOperationHandler');
      expect(lineage.has('cs:Repositories.Mcp.IMcpOperationHandler')).toBe(false);
    });
  });
});
