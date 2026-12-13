import { describe, expect, it } from 'vitest';
import type { ExternalCall } from '../view-data/details';
import type { ViewData } from '../view-data/view-data';
import { groupExternalCalls, resolveExternalSubject } from './external-groups';

const CALLS: readonly ExternalCall[] = [
  { from: 'cs:A.Load', service: 'api.partner.com', kind: 'http', target: 'GET https://api.partner.com/v1/users', heuristic: false },
  { from: 'cs:B.Sync', service: 'api.partner.com', kind: 'http', target: 'GET https://api.partner.com/v1/users', heuristic: false },
  { from: 'cs:C.Save', service: 'api.partner.com', kind: 'http', target: 'POST https://api.partner.com/v1/users', heuristic: false },
  { from: 'cs:D.Get', service: 'Redis', kind: 'cache', target: 'StringGetAsync "user:{id}" -> UserProfile', heuristic: false },
  { from: 'cs:E.Set', service: 'Redis', kind: 'cache', target: 'StringSetAsync "user:{id}" (UserProfile)', heuristic: false },
];

describe('external-groups', () => {
  it('HTTP 呼叫依 Endpoint 合併去重並區分讀寫，寫入排在前面', () => {
    const sections = groupExternalCalls(CALLS.slice(0, 3), 'all', '');

    expect(sections).toHaveLength(1);
    expect(sections[0]?.targets.map((item) => [item.label, item.writeCount, item.readCount, item.callers.length])).toEqual([
      ['POST https://api.partner.com/v1/users', 1, 0, 1],
      ['GET https://api.partner.com/v1/users', 0, 2, 2],
    ]);
  });

  it('Redis 讀寫同一個 Key 會歸在一起並帶出推斷的 Value 型別', () => {
    const sections = groupExternalCalls(CALLS.slice(3), 'all', '');

    expect(sections[0]?.targets).toHaveLength(1);
    expect(sections[0]?.targets[0]).toMatchObject({
      label: '"user:{id}"',
      readCount: 1,
      writeCount: 1,
      valueTypes: ['UserProfile'],
    });
  });

  it('支援用外部群組 ID 解析出群組內所有外部服務呼叫', () => {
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
