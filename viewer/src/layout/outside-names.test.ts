import { describe, expect, it } from 'vitest';
import { splitDependencyBoundary } from '../filter/dependency-boundary';
import type { DependencyCard, DependencyLevelView } from '../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../view-data/architecture';
import { placeBoundedNodes, splitBoundedLevel } from './bounded-canvas';
import { DEPENDENCY_CARD_HEIGHT } from './dependency-canvas';
import { translatePlural } from '../i18n/translate';
import { measureRenderedWidth } from './card-width';
import { OUTSIDE_NAMES, placeOutsideNames, wrapLines, type OutsideRow } from './outside-names';

const createUnit = (id: string, name = id): DependencyUnit => ({ id, name, kind: 'namespace', region: 'backend', class_count: 1, parent: 'scope' });
const createCard = (id: string, order: number): DependencyCard => ({ unit: createUnit(id), rank: order, order, isolated: false, expandable: false });
const link = (from: string, to: string, marks: Partial<DependencyEdge> = {}): DependencyEdge => ({ from, to, count: 1, kinds: { calls: 1 }, ...marks });

function createLevel(cards: DependencyCard[], outside: DependencyUnit[], edges: DependencyEdge[]): DependencyLevelView {
  return { scope: createUnit('scope'), trail: [], cards, outside, externals: [], edges, cycles: [], cycleBreaks: [], skippedTestClasses: 0, skippedRootFiles: 0 };
}

const listTexts = (row: OutsideRow | undefined) => row?.lines.flatMap((line) => line.names).map((name) => name.text);

const CORE = createLevel(
  [createCard('a', 0), createCard('b', 1), createCard('c', 2)],
  [createUnit('api', 'Ims.Api'), createUnit('service', 'Ims.Service'), createUnit('infra', 'Ims.Infrastructure'), createUnit('redo', 'MesRedo')],
  [
    link('api', 'a'), link('service', 'a'), link('infra', 'a'),
    link('api', 'b'), link('service', 'b'), link('infra', 'b'),
    link('api', 'c'), link('infra', 'c'), link('redo', 'c', { violation: true }),
  ],
);

describe('卡片下緣外面的名字', () => {
  it('長條和卡片的名字照連到幾張卡排，一樣多再照名字', () => {
    const boundary = splitDependencyBoundary(CORE);

    expect(boundary.users.map((item) => item.id)).toEqual(['api', 'infra', 'service', 'redo']);
    expect(boundary.linksByCard.get('c')?.users.map((one) => one.item.id)).toEqual(['api', 'infra', 'redo']);
  });

  it('大部分名字共用的開頭在卡片上拿掉，長條寫一次拿掉了什麼', () => {
    const names = placeOutsideNames(splitDependencyBoundary(CORE));

    expect(names.prefix).toBe('Ims.');
    expect(listTexts(names.byCard.get('c')?.shortRows[0])).toEqual(['Api', 'Infrastructure', 'MesRedo']);
  });

  it('拿掉開頭後太短的名字留全名', () => {
    const level = createLevel([createCard('a', 0)], [createUnit('x', 'Ims.Api'), createUnit('y', 'Ims.UI'), createUnit('z', 'Ims.Core')], [link('x', 'a'), link('y', 'a'), link('z', 'a')]);

    expect(listTexts(placeOutsideNames(splitDependencyBoundary(level)).byCard.get('a')?.shortRows[0])).toEqual(['Api', 'Core', 'Ims.UI']);
  });

  it('一個方向最多兩行，放不下的收成「… +N」，展開後全部列出', () => {
    const outside = Array.from({ length: 12 }, (_, index) => createUnit(`o${index}`, `outsideFolder${index}`));
    const level = createLevel([createCard('a', 0)], outside, outside.map((unit) => link('a', unit.id)));
    const card = placeOutsideNames(splitDependencyBoundary(level)).byCard.get('a');
    const row = card?.shortRows[0];

    expect(row?.lines.length).toBeLessThanOrEqual(OUTSIDE_NAMES.maxLines);
    expect((row?.hidden ?? 0) + (row?.lines.flatMap((line) => line.names).length ?? 0)).toBe(12);
    expect(row?.hidden).toBeGreaterThan(0);
    expect(card?.fullRows[0]?.lines.flatMap((line) => line.names).length).toBe(12);
    expect(card?.fullHeight).toBeGreaterThan(card?.height ?? 0);
  });

  it('一層的卡高照收起來的名字算，名字很多的卡不會讓每張卡變很高', () => {
    const outside = Array.from({ length: 30 }, (_, index) => createUnit(`o${index}`, `outsideFolder${index}`));
    const level = createLevel([createCard('a', 0), createCard('b', 1)], outside, [link('a', 'b'), ...outside.map((unit) => link('a', unit.id))]);
    const bounded = splitBoundedLevel(level);
    const card = placeBoundedNodes(bounded).find((node) => node.id === 'b');

    expect(card?.height).toBe(bounded.names.byCard.get('a')?.height);
    expect(card?.height).toBeLessThan(bounded.names.byCard.get('a')?.fullHeight ?? 0);
    expect(card?.height).toBeGreaterThan(DEPENDENCY_CARD_HEIGHT);
  });

  it('「還有 N 個」跟名字一起折行，放不下就自己一行，畫出來的行數跟算的一樣', () => {
    const lineWidth = 232 - 2 * 14 - 2 - OUTSIDE_NAMES.icon;
    const measure = (text: string) => Math.ceil(measureRenderedWidth(text, OUTSIDE_NAMES.font, 'ui'));

    for (const length of [4, 8, 12, 16]) {
      const outside = Array.from({ length: 9 }, (_, index) => createUnit(`o${index}`, `${'n'.repeat(length)}${index}`));
      const level = createLevel([createCard('a', 0)], outside, outside.map((unit) => link('a', unit.id)));
      const row = placeOutsideNames(splitDependencyBoundary(level)).byCard.get('a')?.shortRows[0];
      const last = row?.lines.at(-1);
      const lastWidth = (last?.names ?? []).reduce((sum, name) => sum + measure(name.text) + OUTSIDE_NAMES.gap, 0) + measure(translatePlural('canvas.dependency.boundary.more', row?.hidden ?? 0)) + 14;

      expect(row?.hidden).toBeGreaterThan(0);
      expect(row?.lines.length).toBeLessThanOrEqual(OUTSIDE_NAMES.maxLines);
      expect(lastWidth).toBeLessThanOrEqual(lineWidth);
    }
  });

  it('照寬度折行，一個放不下的名字自己一行', () => {
    expect(wrapLines([], 100, 4)).toEqual([]);
    expect(wrapLines([40, 40, 40], 100, 4)).toEqual([[0, 1], [2]]);
    expect(wrapLines([120, 20], 100, 4)).toEqual([[0], [1]]);
  });
});
