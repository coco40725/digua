import { describe, expect, it } from 'vitest';
import type { ExternalCall } from '../../view-data/details';
import { classifyExternalRegion, describeServiceDetail } from '../../view-data/external-services';

const call = (kind: ExternalCall['kind'], target: string): ExternalCall => ({ from: 'cs:a', service: 'Elasticsearch', kind, target, heuristic: false });

describe('功能：資料庫關聯圖', () => {
  describe('規則：搜尋索引放在資料庫區，寫出讀還是寫', () => {
    it('搜尋服務放資料庫區，其他外部呼叫放外部服務區', () => {
      expect(classifyExternalRegion('search')).toBe('database');
      expect(classifyExternalRegion('http')).toBe('external');
      expect(classifyExternalRegion('cache')).toBe('external');
    });

    it('索引卡寫「讀取」或「寫入」', () => {
      expect(describeServiceDetail([call('search', 'GetAsync'), call('search', 'BulkAsync')])).toBe('讀取、寫入');
      expect(describeServiceDetail([call('search', 'CountAsync')])).toBe('讀取');
      expect(describeServiceDetail([call('search', 'DeleteAsync')])).toBe('寫入');
      expect(describeServiceDetail([call('http', 'POST')])).toBe('POST');
    });
  });
});
