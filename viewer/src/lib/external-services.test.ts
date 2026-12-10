import { describe, expect, it } from 'vitest';
import type { ExternalCall } from '../view-data/details';
import { classifyExternalRegion, describeServiceDetail } from './external-services';

const call = (kind: ExternalCall['kind'], target: string): ExternalCall => ({ from: 'cs:a', service: 'Elasticsearch', kind, target, heuristic: false });

describe('搜尋索引算資料，放資料庫區', () => {
  it('搜尋服務歸資料庫區，其他外部呼叫留在外部服務區', () => {
    expect(classifyExternalRegion('search')).toBe('database');
    expect(classifyExternalRegion('http')).toBe('external');
    expect(classifyExternalRegion('cache')).toBe('external');
  });

  it('索引卡寫出讀還是寫，不寫第一個呼叫的方法名', () => {
    expect(describeServiceDetail([call('search', 'GetAsync'), call('search', 'BulkAsync')])).toBe('讀取、寫入');
    expect(describeServiceDetail([call('search', 'CountAsync')])).toBe('讀取');
    expect(describeServiceDetail([call('search', 'DeleteAsync')])).toBe('寫入');
    expect(describeServiceDetail([call('http', 'POST')])).toBe('POST');
  });
});
