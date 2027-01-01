import { describe, expect, it } from 'vitest';
import type { CardModel, EdgeModel } from '../../view-data/card-model';
import type { CardNeighbors } from '../../view-data/card-neighbors';
import type { LayoutGroup, LayoutStructure } from '../../view-data/layout-groups';
import { collapseFocusStructure, findFocusGroupKey } from '../../filter/focus-collapse';
import { formatNeighborGroupKey } from '../../filter/neighbor-groups';

function createCard(id: string, title = id): CardModel {
  return {
    id, kind: 'class', title, tag: '類別', detail: '', region: 'backend', members: [], footer: [],
    changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: 80,
  };
}

function createEdge(source: string, target: string, kind = 'calls'): EdgeModel {
  return { id: `${source}>${target}|${kind}`, source, target, sourceHandle: 'out', targetHandle: 'in', kind, focused: false, dimmed: false, indirect: false };
}

const focusId = 'class:IClock';
const serviceMes = ['class:m1', 'class:m2', 'class:m3'];
const serviceForms = ['class:f1', 'class:f2'];
const apiCards = ['class:a1', 'class:a2'];
const allUpstream = [...serviceMes, ...serviceForms, ...apiCards];
const structure: LayoutStructure = {
  groups: [{ id: 'group:backend', region: 'backend', label: '後端', level: 0, children: [focusId, ...allUpstream, 'class:TaipeiClock'] }],
  cards: [createCard(focusId, 'IClock'), ...allUpstream.map((id) => createCard(id)), createCard('class:TaipeiClock', 'TaipeiClock')],
  edges: [...allUpstream.map((id) => createEdge(id, focusId)), createEdge(focusId, 'class:TaipeiClock', 'implements')],
};
const neighborsByCard = new Map<string, CardNeighbors>([
  [focusId, { up: allUpstream.map((id) => ({ id, title: id })), down: [{ id: 'class:TaipeiClock', title: 'TaipeiClock' }] }],
]);
const pathsByCard = new Map<string, string[]>([
  ['class:m1', ['Ims.Service', 'MesSync']],
  ['class:m2', ['Ims.Service', 'MesSync']],
  ['class:m3', ['Ims.Service', 'MesSync']],
  ['class:f1', ['Ims.Service', 'Forms']],
  ['class:f2', ['Ims.Service', 'Forms']],
  ['class:a1', ['Ims.Api', 'ClientLogs']],
  ['class:a2', ['Ims.Api', 'ClientLogs']],
]);

const startId = 'class:Store';
const downIds = ['class:d1', 'class:d2', 'class:d3', 'class:d4', 'class:d5'];
const implemented = new Set(['class:d1', 'class:d2', 'class:d3']);
const folders = ['a', 'b', 'c', 'd', 'e'];
const layerPaths = new Map(downIds.map((id, index) => [id, ['eform', folders[index] ?? '']]));
const layerNeighbors = new Map<string, CardNeighbors>([[startId, { up: [{ id: 'class:d1', title: 'class:d1' }], down: downIds.map((id) => ({ id, title: id })) }]]);
const frames: LayoutGroup[] = downIds.map((id, index) => ({ id: `group:focus:${folders[index] ?? ''}`, region: 'backend', label: folders[index] ?? '', level: 1, children: [id] }));
const layerStructure: LayoutStructure = {
  groups: [{ id: 'group:backend', region: 'backend', label: '後端', level: 0, children: [startId, ...frames] }],
  cards: [createCard(startId, 'Store'), ...downIds.map((id) => createCard(id))],
  edges: downIds.map((id) => createEdge(startId, id, implemented.has(id) ? 'implements' : 'calls')),
};
const eformKey = formatNeighborGroupKey(startId, 'down', 'root/eform');

describe('功能：局部圖', () => {
  describe('規則：上游太多時先收成一張群組卡，可以一層層打開', () => {
    it('很多類別用到它時收成一張，下游不多就直接畫', () => {
      const collapsed = collapseFocusStructure(structure, {
        neighborsByCard, pathsByCard, expandedGroups: new Set(), startIds: new Set([focusId]),
      });
      const titles = collapsed.cards.map((card) => card.title);

      expect(titles).toEqual(['IClock', 'TaipeiClock', 'Ims.Service', 'Ims.Api']);
      expect(collapsed.edges.filter((edge) => edge.target === focusId)).toHaveLength(2);
      expect(findFocusGroupKey(collapsed.cards[2]?.id ?? '')).toBe(formatNeighborGroupKey(focusId, 'up', 'root/Ims.Service'));
    });

    it('打開一組只拆那一組，其他還是收著', () => {
      const serviceKey = formatNeighborGroupKey(focusId, 'up', 'root/Ims.Service');
      const expandedOne = collapseFocusStructure(structure, {
        neighborsByCard, pathsByCard, expandedGroups: new Set([serviceKey]), startIds: new Set([focusId]),
      });

      expect(expandedOne.cards.map((card) => card.title)).toEqual(['IClock', 'TaipeiClock', 'MesSync', 'Forms', 'Ims.Api']);

      const mesKey = formatNeighborGroupKey(focusId, 'up', 'root/Ims.Service/MesSync');
      const expandedTwo = collapseFocusStructure(structure, {
        neighborsByCard, pathsByCard, expandedGroups: new Set([serviceKey, mesKey]), startIds: new Set([focusId]),
      });

      expect(expandedTwo.cards.map((card) => card.title)).toEqual(['IClock', 'class:m1', 'class:m2', 'class:m3', 'TaipeiClock', 'Forms', 'Ims.Api']);
    });

    it('選了方法時，直接呼叫它的卡單獨畫，不收進群組', () => {
      const rowId = 'cs:IClock#Now';
      const withRow: LayoutStructure = {
        ...structure,
        edges: [...structure.edges, { ...createEdge('class:m1', focusId), id: 'm1>now', targetHandle: `in:${rowId}` }],
      };
      const collapsed = collapseFocusStructure(withRow, {
        neighborsByCard, pathsByCard, expandedGroups: new Set(), startIds: new Set([focusId, rowId]),
      });
      const serviceGroup = collapsed.cards.find((card) => card.title === 'Ims.Service');

      expect(collapsed.cards.map((card) => card.id)).toContain('class:m1');
      expect(serviceGroup?.depthToggle?.label).toBe('展開下一層（4 張）');
    });

    it('收起來的卡寫出這些是用到它的', () => {
      const collapsed = collapseFocusStructure(structure, {
        neighborsByCard, pathsByCard, expandedGroups: new Set(), startIds: new Set([focusId]),
      });

      expect(collapsed.cards.find((card) => card.title === 'Ims.Service')?.detail).toBe('上游');
    });

    it('同一次打開的包在一個框裡，按框收回去', () => {
      const serviceKey = formatNeighborGroupKey(focusId, 'up', 'root/Ims.Service');
      const expanded = collapseFocusStructure(structure, {
        neighborsByCard, pathsByCard, expandedGroups: new Set([serviceKey]), startIds: new Set([focusId]),
      });
      const frame = expanded.groups[0]?.children.find((child): child is LayoutGroup => typeof child !== 'string');

      expect(frame?.label).toBe('Ims.Service：上游');
      expect(frame?.depthKey).toBe(serviceKey);
      expect(frame?.children).toHaveLength(2);
    });

    it('打開後散在好幾個資料夾，還是包在同一個框，只有外框能收起', () => {
      const expanded = collapseFocusStructure(layerStructure, { neighborsByCard: layerNeighbors, pathsByCard: layerPaths, expandedGroups: new Set([eformKey]), startIds: new Set([startId]) });
      const region = expanded.groups[0];
      const wrapper = region?.children.find((child): child is LayoutGroup => typeof child !== 'string');
      const inner = (wrapper?.children ?? []).filter((child): child is LayoutGroup => typeof child !== 'string');

      expect(region?.children).toHaveLength(2);
      expect(wrapper?.depthKey).toBe(eformKey);
      expect(wrapper?.label).toBe('eform：下游，3 張實作，1 張雙向');
      expect(inner.map((frame) => frame.label)).toEqual(folders);
      expect(inner.every((frame) => frame.depthKey === undefined && frame.level === 2)).toBe(true);
    });

    it('上下游都有的算在下游，寫出「3 張實作，1 張雙向」', () => {
      const collapsed = collapseFocusStructure(layerStructure, { neighborsByCard: layerNeighbors, pathsByCard: layerPaths, expandedGroups: new Set(), startIds: new Set([startId]) });

      expect(collapsed.cards.find((card) => card.title === 'eform')?.detail).toBe('下游，3 張實作，1 張雙向');
    });
  });
});
