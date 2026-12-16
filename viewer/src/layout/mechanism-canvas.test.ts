import { describe, expect, it } from 'vitest';
import type { Mechanism, MechanismTouch } from '../view-data/mechanism';
import { addRouteActions, buildMechanismStructure, describeMechanismTitle, findMechanismSymbol, listMechanismBreaks } from './mechanism-canvas';

const DRAFTS = 'localStorage:app.draft';
const ONLINE = 'window:online';
const WRITE = 'ts:src/drafts.ts:writeDraft';
const READ = 'ts:src/drafts.ts:readDraft';
const SAVE = 'ts:src/editor.ts:saveLocally';
const PAGE = 'ts:src/OrderPage.tsx:OrderPage';
const LISTEN = 'ts:src/useOnline.ts:useOnline';
const SYNC = 'ts:src/sync.ts:syncDrafts';
const SEND = 'ts:src/sync.ts:sendDraft';
const CLEAR = 'ts:src/drafts.ts:clearDraft';

const touch = (symbol: string, operation: string, channel: string, location?: string): MechanismTouch => ({
  symbol, name: symbol.split(':').at(-1) ?? symbol, location, 'op': operation, api: 'api', channel, key_source: 'literal',
});

function createMechanism(): Mechanism {
  return {
    channels: [
      { kind: 'storage', channel: DRAFTS, touches: [touch(WRITE, 'write', DRAFTS, 'src/drafts.ts:3'), touch(READ, 'read', DRAFTS, 'src/drafts.ts:9')] },
      { kind: 'connectivity', channel: ONLINE, touches: [touch(LISTEN, 'listen', ONLINE)] },
    ],
    writers: [{
      touch: touch(WRITE, 'write', DRAFTS),
      callers: { symbol: WRITE, name: 'writeDraft', stores: [{ 'op': 'write', channel: DRAFTS }], next: [{ symbol: SAVE, name: 'saveLocally', next: [{ symbol: PAGE, name: 'OrderPage' }] }] },
    }],
    triggers: [{
      touch: touch(LISTEN, 'listen', ONLINE),
      flows: [{ symbol: SYNC, name: 'syncDrafts', location: 'src/sync.ts:4', next: [
        { symbol: SEND, name: 'sendDraft', requests: ['POST /api/drafts'] },
        { symbol: CLEAR, name: 'clearDraft', stores: [{ 'op': 'remove', channel: DRAFTS }] },
      ] }],
    }],
    starts: [],
    breaks: [{ touch: touch('ts:src/storage.ts:readAny', 'read', 'localStorage:*', 'src/storage.ts:9'), reason: 'dynamic-key' }],
    tests: [{ path: 'src/drafts.test.ts', classes: 1 }],
  } as Mechanism;
}

const describeEdges = (mechanism: Mechanism) => buildMechanismStructure(mechanism).edges.map((edge) => [edge.source, edge.target, edge.kind, edge.label ?? ''].join(' '));
const channelCard = (channel: string) => `mechanism-channel:${channel}`;
const symbolCard = (symbol: string) => `mechanism-symbol:${symbol}`;

describe('機制換成局部圖的卡片和線', () => {
  it('一個通道一張卡，每個碰到它的地方一列，寫出動作、名字和位置', () => {
    const structure = buildMechanismStructure(createMechanism());
    const drafts = structure.cards.find((card) => card.id === channelCard(DRAFTS));

    expect(drafts?.title).toBe(DRAFTS);
    expect(drafts?.tag).toBe('storage');
    expect(drafts?.members.map((row) => [row.label, row.note])).toEqual([['write writeDraft', 'src/drafts.ts:3'], ['read readDraft', 'src/drafts.ts:9']]);
  });

  it('寫入的地方沿著呼叫者樹往上接，最後寫進通道', () => {
    const edges = describeEdges(createMechanism());

    expect(edges).toContain(`${symbolCard(PAGE)} ${symbolCard(SAVE)} calls `);
    expect(edges).toContain(`${symbolCard(SAVE)} ${symbolCard(WRITE)} calls `);
    expect(edges).toContain(`${symbolCard(WRITE)} ${channelCard(DRAFTS)} writes `);
  });

  it('監聽的地方從通道接出來，再照觸發後的呼叫往下接', () => {
    const edges = describeEdges(createMechanism());

    expect(edges).toContain(`${channelCard(ONLINE)} ${symbolCard(LISTEN)} reads listen`);
    expect(edges).toContain(`${symbolCard(LISTEN)} ${symbolCard(SYNC)} calls `);
    expect(edges).toContain(`${symbolCard(SYNC)} ${symbolCard(SEND)} calls `);
    expect(edges).toContain(`${symbolCard(SYNC)} ${symbolCard(CLEAR)} calls `);
  });

  it('觸發後的步驟寫回有卡的通道時，多一條線回到那張通道卡，列出它存了什麼、打了哪支 API', () => {
    const structure = buildMechanismStructure(createMechanism());
    const send = structure.cards.find((card) => card.id === symbolCard(SEND));
    const clear = structure.cards.find((card) => card.id === symbolCard(CLEAR));

    expect(describeEdges(createMechanism())).toContain(`${symbolCard(CLEAR)} ${channelCard(DRAFTS)} writes `);
    expect(clear?.members.map((row) => row.label)).toEqual([`remove ${DRAFTS}`]);
    expect(send?.members.map((row) => row.label)).toEqual(['request POST /api/drafts']);
  });

  it('同一個函式出現在好幾棵樹裡也只畫一張卡，線不重複', () => {
    const structure = buildMechanismStructure(createMechanism());
    const cardIds = structure.cards.map((card) => card.id);
    const edgeIds = structure.edges.map((edge) => edge.id);

    expect(cardIds.filter((id) => id === symbolCard(WRITE))).toHaveLength(1);
    expect(new Set(edgeIds).size).toBe(edgeIds.length);
  });

  it('沒有卡的通道不畫線', () => {
    const mechanism = createMechanism();

    mechanism.channels = mechanism.channels.filter((channel) => channel.channel !== DRAFTS);

    expect(describeEdges(mechanism).filter((edge) => edge.includes(channelCard(DRAFTS)))).toEqual([]);
  });

  it('讀不準的地方寫出是誰、在哪、為什麼', () => {
    expect(listMechanismBreaks(createMechanism())).toEqual(['readAny（src/storage.ts:9）：key 執行時才決定']);
  });

  it('碰到機制的測試不畫成卡，也不寫進任何字', () => {
    const structure = buildMechanismStructure(createMechanism());
    const texts = structure.cards.flatMap((card) => [card.title, card.detail, ...card.members.map((row) => `${row.label} ${row.note}`)]);

    expect(texts.filter((text) => text.includes('drafts.test.ts'))).toEqual([]);
  });

  it('有對應路徑的入口卡多一顆「在路徑打開」，其他卡沒有', () => {
    const structure = addRouteActions(buildMechanismStructure(createMechanism()), new Set([PAGE]));
    const withAction = structure.cards.filter((card) => card.moreLabel !== undefined).map((card) => card.id);
    const page = structure.cards.find((card) => card.id === symbolCard(PAGE));
    const plain = buildMechanismStructure(createMechanism()).cards.find((card) => card.id === symbolCard(PAGE));

    expect(withAction).toEqual([symbolCard(PAGE)]);
    expect(page?.moreLabel).toBe('在路徑打開');
    expect(page?.height).toBeGreaterThan(plain?.height ?? 0);
  });

  it('卡片、列、通道列都找得回背後的函式', () => {
    expect(findMechanismSymbol(symbolCard(SEND))).toBe(SEND);
    expect(findMechanismSymbol(`${symbolCard(CLEAR)}|store|remove|${DRAFTS}`)).toBe(CLEAR);
    expect(findMechanismSymbol(`mechanism-touch:1|${READ}`)).toBe(READ);
    expect(findMechanismSymbol(channelCard(DRAFTS))).toBeUndefined();
  });

  it('標題只寫起點的名字，超過兩個收成「等 N 個」', () => {
    expect(describeMechanismTitle([`channel:${DRAFTS}`, 'symbol:saveDraft'])).toBe(`${DRAFTS}、saveDraft`);
    expect(describeMechanismTitle(['kind:timer', 'channel:a', 'channel:b'])).toBe('timer、a 等 3 個');
  });
});
