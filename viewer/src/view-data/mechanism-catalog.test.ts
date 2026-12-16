import { describe, expect, it } from 'vitest';
import { createViewData } from '../test/view-data-fixtures';
import { buildMechanismCatalog, filterMechanismCatalog } from './mechanism-catalog';

const touch = (kind: string, channel: string, via?: string) => ({ from: `ts:src/a.ts:${channel}`, kind, 'op': 'read', api: 'api', channel, key_source: 'literal', via });

const report = createViewData({
  channel_touches: [
    touch('timer', 'timer:interval'),
    touch('storage', 'localStorage:app.draft'),
    touch('connectivity', 'window:online'),
    touch('storage', 'localStorage:app.draft'),
    touch('storage', 'indexedDB:cache'),
    touch('storage', 'localStorage:app.draft', 'ts:src/storage.ts:readStored'),
    touch('storage', 'localStorage:only.wrapped', 'ts:src/storage.ts:readStored'),
  ],
});

describe('左邊的機制清單', () => {
  it('照種類分組，順序是儲存、連線、計時器；一個通道一列，數直接碰到它的地方', () => {
    const groups = buildMechanismCatalog(report);

    expect(groups.map((group) => group.label)).toEqual(['儲存', '連線', '計時器']);
    expect(groups[0]?.channels).toEqual([
      { seed: 'channel:indexedDB:cache', channel: 'indexedDB:cache', count: 1 },
      { seed: 'channel:localStorage:app.draft', channel: 'localStorage:app.draft', count: 2 },
    ]);
  });

  it('沒有通道的報告清單是空的', () => {
    expect(buildMechanismCatalog(createViewData({}))).toEqual([]);
  });

  it('搜尋不分大小寫，只留對得到的通道和它的組', () => {
    const groups = filterMechanismCatalog(buildMechanismCatalog(report), 'DRAFT');

    expect(groups.map((group) => [group.kind, group.channels.map((row) => row.channel)])).toEqual([['storage', ['localStorage:app.draft']]]);
    expect(filterMechanismCatalog(buildMechanismCatalog(report), '  ')).toHaveLength(3);
  });
});
