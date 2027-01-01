import { describe, expect, it } from 'vitest';
import type { ExternalCall } from '../../view-data/details';
import type { ViewData } from '../../view-data/view-data';
import { groupExternalCalls, resolveExternalSubject } from '../../filter/external-groups';

const CALLS: readonly ExternalCall[] = [
  { from: 'cs:A.Load', service: 'api.partner.com', kind: 'http', target: 'GET https://api.partner.com/v1/users', heuristic: false },
  { from: 'cs:B.Sync', service: 'api.partner.com', kind: 'http', target: 'GET https://api.partner.com/v1/users', heuristic: false },
  { from: 'cs:C.Save', service: 'api.partner.com', kind: 'http', target: 'POST https://api.partner.com/v1/users', heuristic: false },
  { from: 'cs:D.Get', service: 'Redis', kind: 'cache', target: 'StringGetAsync "user:{id}" -> UserProfile', heuristic: false },
  { from: 'cs:E.Set', service: 'Redis', kind: 'cache', target: 'StringSetAsync "user:{id}" (UserProfile)', heuristic: false },
];

describe('功能：詳細資料', () => {
  describe('規則：外部服務的細節把同一支 API 的呼叫合成一筆，寫入排前面', () => {
    it('同一個 GET 被兩個地方呼叫，合成一筆、列出兩個呼叫者，POST 排在它前面', () => {
      const sections = groupExternalCalls(CALLS.slice(0, 3), 'all', '');

      expect(sections).toHaveLength(1);
      expect(sections[0]?.targets.map((item) => [item.label, item.writeCount, item.readCount, item.callers.length])).toEqual([
        ['POST https://api.partner.com/v1/users', 1, 0, 1],
        ['GET https://api.partner.com/v1/users', 0, 2, 2],
      ]);
    });

    it('Redis 讀和寫同一個 key 歸成一筆，並寫出值的型別', () => {
      const sections = groupExternalCalls(CALLS.slice(3), 'all', '');

      expect(sections[0]?.targets).toHaveLength(1);
      expect(sections[0]?.targets[0]).toMatchObject({
        label: '"user:{id}"',
        readCount: 1,
        writeCount: 1,
        valueTypes: ['UserProfile'],
      });
    });

    it('點地圖上的外部服務群組，列出群組裡所有服務的呼叫', () => {
      const report = {
        external_calls: CALLS,
        architecture: {
          dependencies: {
            units: [],
            levels: [],
            externals: [{ id: 'ext:http', kind: 'http', name: 'External HTTP', members: ['external:api.partner.com'], count: 1 }],
          },
        },
      } as unknown as ViewData;
      const subject = resolveExternalSubject(report, 'ext:http');

      expect(subject.calls).toHaveLength(3);
    });
  });
});
