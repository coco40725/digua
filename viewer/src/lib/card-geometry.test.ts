import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import mockText from '../../demo/mock-extensions.json?raw';
import { sourceFiles } from '../test/sourceFiles';
import { buildArchitectureOverlay, buildArchitectureStructure } from './architecture-canvas';
import { CARD_BORDER, CARD_DIVIDER, CARD_HEADER, CARD_PADDING, FOOTER_LINE, ROW_HEIGHT, measureCardHeight, measureRowCenter } from './card-model';
import type { ElkNodeJson } from './elk-graph';
import { listPackedVariants } from './elk-variants';
import { readElkLayout } from './elk-result';
import { formatSignature } from './member-text';
import { parseReport } from './parse-report';
import { formatRestKey } from './folder-tree';
import { resolveRowRoute } from './row-routes';

const cardCss = `\n${sourceFiles().find((file) => file.path === 'src/components/card-node.css')?.text ?? ''}`;
const themeCss = sourceFiles().find((file) => file.path === 'src/styles/theme.css')?.text ?? '';

function readRule(selector: string): string {
  const start = cardCss.indexOf(`\n${selector} {`);

  return start < 0 ? '' : cardCss.slice(start, cardCss.indexOf('}', start));
}

function readPixels(selector: string, property: string): number | undefined {
  const value = new RegExp(`\\n\\s*${property}:\\s*([^;]+);`).exec(readRule(selector))?.[1]?.trim() ?? '';
  const resolved = value.replace(/var\(--([\w-]+)\)/g, (_, token: string) => new RegExp(`--${token}:\\s*([^;]+);`).exec(themeCss)?.[1] ?? '');

  return /^\d+px/.test(resolved) ? Number.parseFloat(resolved) : undefined;
}

describe('卡片的尺寸常數跟 CSS 一致', () => {
  it('列高、卡片頭、上下留白、外框、分隔線、頁尾行高', () => {
    expect(readPixels('.members li', 'height')).toBe(ROW_HEIGHT);
    expect(readPixels('header', 'height')).toBe(CARD_HEADER);
    expect(readPixels('.members', 'padding')).toBe(CARD_PADDING / 2);
    expect(readPixels('.more.only-row', 'margin')).toBe(CARD_PADDING / 2);
    expect(readPixels('.more', 'height')).toBe(ROW_HEIGHT);
    expect(readPixels('.card', 'border')).toBe(CARD_BORDER);
    expect(readPixels('header + .members,\nheader + .more,\nheader + .footer', 'border-top')).toBe(CARD_DIVIDER);
    expect(readPixels('.footer', 'padding')).toBe(CARD_PADDING);
    expect(readPixels('.footer li', 'line-height')).toBe(FOOTER_LINE);
  });

  it('沒有成員時不畫分隔線，高度只有外框加卡片頭', () => {
    expect(measureCardHeight(0)).toBe(CARD_BORDER * 2 + CARD_HEADER);
    expect(measureCardHeight(2)).toBe(CARD_BORDER * 2 + CARD_HEADER + CARD_DIVIDER + CARD_PADDING + ROW_HEIGHT * 2);
    expect(measureRowCenter(1) - measureRowCenter(0)).toBe(ROW_HEIGHT);
  });
});

describe('方法列的線', () => {
  it('每一條方法列的線，起點和終點都在那一列的正中間，而且不會折出一個往回勾的小鉤子', async () => {
    const report = parseReport(JSON.stringify({ ...JSON.parse(demoText), ...JSON.parse(mockText) }));
    const moduleKeys = (report.system_map?.projects ?? []).flatMap((project) => project.modules.map((module) => `module:${project.name}/${module.name}`));
    const expandedModules = new Set([...moduleKeys, ...moduleKeys.map(formatRestKey)]);
    const request = { report, expandedModules, expandedCards: new Set<string>() };
    const structure = buildArchitectureStructure(request);
    const laid = await new ELK().layout(listPackedVariants(structure, 1.8)[0]?.graph as never);
    const layout = readElkLayout(laid as unknown as ElkNodeJson, structure.groups, structure.cards);
    const cardsById = new Map(layout.cards.map((card) => [card.id, card]));
    const edges = buildArchitectureOverlay(structure, request, 'cs:Shop.Api.Orders.OrderService#UpdateAsync', []).filter((edge) => edge.sourceHandle.startsWith('out:') || edge.targetHandle.startsWith('in:'));

    expect(edges.length).toBeGreaterThan(2);

    for (const edge of edges) {
      const route = resolveRowRoute(edge, layout.routes, cardsById) ?? [];
      const source = cardsById.get(edge.source);
      const target = cardsById.get(edge.target);
      const sourceRow = source?.members.findIndex((row) => `out:${row.id}` === edge.sourceHandle) ?? -1;
      const targetRow = target?.members.findIndex((row) => `in:${row.id}` === edge.targetHandle) ?? -1;

      if (sourceRow >= 0) expect(route[0]?.y).toBe((source?.y ?? 0) + measureRowCenter(sourceRow));
      if (targetRow >= 0) expect(route.at(-1)?.y).toBe((target?.y ?? 0) + measureRowCenter(targetRow));

      const steps = route.slice(1).map((point, index) => ({ dx: point.x - (route[index]?.x ?? 0), dy: point.y - (route[index]?.y ?? 0) }));
      const hooks = steps.slice(2).filter((step, index) => step.dy * (steps[index]?.dy ?? 0) < 0 && Math.abs(steps[index + 1]?.dx ?? 0) < 24);

      expect(hooks).toEqual([]);
    }
  });
});

describe('formatSignature', () => {
  it('只留參數名；沒有參數或認不得時不顯示', () => {
    expect(formatSignature('[HttpPut("{id}")] public Task Update(int id, decimal total)')).toBe('(id, total)');
    expect(formatSignature('saveOrder(id: number, total: number): Promise<AxiosResponse>')).toBe('(id, total)');
    expect(formatSignature('placeOrder(order: { id: number; total: number }): Promise<AxiosResponse>')).toBe('(order)');
    expect(formatSignature('Task<Dictionary<string, int>> Load(Dictionary<string, int> map, bool all = true)')).toBe('(map, all)');
    expect(formatSignature('Task<IEnumerable<Order>> ListAsync()')).toBeUndefined();
    expect(formatSignature('mutation UpdateOrder')).toBe('mutation');
    expect(formatSignature('Field order → OrderService.FindAsync(id)')).toBe('→ OrderService.FindAsync');
    expect(formatSignature(undefined)).toBeUndefined();
  });

  it('解構參數顯示 props 的名字，太長就截斷；拿不到名字就整段不顯示', () => {
    expect(formatSignature('Form({ id, total }: Props): JSX.Element')).toBe('({ id, total })');
    expect(formatSignature('export function RecordPage({ rosterGraceMs = GRACE, autosaveMs }?: { rosterGraceMs?: number; autosaveMs?: number; }): JSX.Element')).toBe('({ rosterGraceMs, autosaveMs })');
    expect(formatSignature('function reportApiFailure({ path: rawPath, method, body, status }: ApiFailure): void')).toBe('({ path, method, body 等 4 個 })');
    expect(formatSignature('createPhotoWrite({ formKind, cellChange }: CellWriting, base: CellWriteBase)')).toBe('({ formKind, cellChange }, base)');
    expect(formatSignature('export const STAFF_LIST = ([code, name]: [any, any]): Staff')).toBe('([code, name])');
    expect(formatSignature('function Shell({ ...rest }: Props): JSX.Element')).toBe('({ ...rest })');
    expect(formatSignature('function Shell({}: Props): JSX.Element')).toBeUndefined();
  });

  it('參數很多時留前面幾個、寫出總數，不用「…」', () => {
    const signature = 'Task RunAsync(long instanceId, long groupId, string state, string reason, int expectedRowVersion, IRestore restoreGroupHandler, IVoid voidGroupHandler, IDelete deleteGroupHandler, string actor, HttpContext http, CancellationToken cancellationToken)';

    expect(formatSignature(signature)).toBe('(instanceId, groupId, state, reason 等 11 個參數)');
    expect(formatSignature(signature)).not.toContain('…');
  });
});
