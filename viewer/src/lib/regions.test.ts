import { describe, expect, it } from 'vitest';
import { classifyRegion } from './regions';
import { isTestLocation } from './test-locations';

describe('classifyRegion', () => {
  it('頁面、前端、GraphQL 文件歸前端，入口和後端歸後端，資料表歸資料庫', () => {
    expect(classifyRegion('request', 'ts:a')).toBe('frontend');
    expect(classifyRegion('backend-entry', 'cs:a')).toBe('backend');
    expect(classifyRegion('table', 'table:shop.orders')).toBe('database');
  });

  it('圖裡沒有的節點（例如介面方法）依 id 的語言判斷', () => {
    expect(classifyRegion(undefined, 'cs:Shop:M:IOrderRepository.SaveAsync')).toBe('backend');
    expect(classifyRegion(undefined, 'ts:web/src/api.ts:request')).toBe('frontend');
  });
});

describe('isTestLocation', () => {
  it('測試資料夾和 .test／.spec 檔都算測試', () => {
    expect(isTestLocation('frontend/src/test/helpers.tsx')).toBe(true);
    expect(isTestLocation('web/__tests__/routes.tsx')).toBe(true);
    expect(isTestLocation('web/src/OrderEdit.spec.tsx')).toBe(true);
  });

  it('一般的頁面檔不算，名字裡含 test 的資料夾也不算', () => {
    expect(isTestLocation('web/src/routes.tsx')).toBe(false);
    expect(isTestLocation('web/src/latest/routes.tsx')).toBe(false);
    expect(isTestLocation(undefined)).toBe(false);
  });
});
