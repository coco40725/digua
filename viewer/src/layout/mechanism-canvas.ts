import { translate } from '../i18n/translate';
import { measureCardHeight, type CardModel, type CardRow, type EdgeModel, type RowTone } from '../view-data/card-model';
import type { LayoutStructure } from '../view-data/layout-groups';
import { readOperation, type Mechanism, type MechanismBreakReason, type MechanismChannel, type MechanismStep, type MechanismStore, type MechanismTouch } from '../view-data/mechanism';
import { describeSeed } from '../view-data/mechanism-catalog';
import { measureCardWidth } from './card-width';

const MECHANISM_CHANNEL_PREFIX = 'mechanism-channel:';
const MECHANISM_SYMBOL_PREFIX = 'mechanism-symbol:';
const MECHANISM_TOUCH_PREFIX = 'mechanism-touch:';
const MECHANISM_CARD_WIDTH = 260;
const WRITE_OPS = new Set(['write', 'remove']);
const READ_OPS = new Set(['read', 'scan', 'listen', 'check']);

interface SymbolDraft {
  symbol: string;
  name: string;
  location?: string;
  members: Map<string, CardRow>;
}

interface MechanismDraft {
  symbols: Map<string, SymbolDraft>;
  edges: Map<string, EdgeModel>;
}

interface EdgeEnds {
  source: string;
  target: string;
  kind: 'calls' | 'writes' | 'reads';
  label?: string;
}

const BREAK_REASONS: Record<MechanismBreakReason, string> = {
  'library-listener': translate('canvas.mechanism.breakLibraryListener'),
  'dynamic-key': translate('canvas.mechanism.breakDynamicKey'),
  'unresolved-parameter': translate('canvas.mechanism.breakUnresolvedParameter'),
};

const formatChannelCardId = (channel: string) => `${MECHANISM_CHANNEL_PREFIX}${channel}`;
const formatSymbolCardId = (symbol: string) => `${MECHANISM_SYMBOL_PREFIX}${symbol}`;

function classifyTone(operation: string): RowTone {
  if (WRITE_OPS.has(operation)) return 'write';

  return READ_OPS.has(operation) ? 'read' : 'plain';
}

function addEdge(draft: MechanismDraft, ends: EdgeEnds): void {
  if (ends.source === ends.target) {
    return;
  }

  const id = `${ends.source}>${ends.target}|${ends.kind}`;

  draft.edges.set(id, { id, source: ends.source, target: ends.target, sourceHandle: 'out', targetHandle: 'in', kind: ends.kind, label: ends.label, focused: true, dimmed: false, indirect: false, affected: true });
}

function recordSymbol(draft: MechanismDraft, step: Pick<MechanismStep, 'symbol' | 'name' | 'location'>): SymbolDraft {
  const known = draft.symbols.get(step.symbol) ?? { symbol: step.symbol, name: step.name, location: step.location, members: new Map<string, CardRow>() };

  draft.symbols.set(step.symbol, known);

  return known;
}

function linkStore(draft: MechanismDraft, cardId: string, store: MechanismStore): void {
  const channelId = formatChannelCardId(store.channel);
  const operation = readOperation(store);

  addEdge(draft, WRITE_OPS.has(operation) ? { source: cardId, target: channelId, kind: 'writes' } : { source: channelId, target: cardId, kind: 'reads', label: operation });
}

function recordStep(draft: MechanismDraft, step: MechanismStep): string {
  const known = recordSymbol(draft, step);
  const cardId = formatSymbolCardId(step.symbol);

  for (const store of step.stores ?? []) {
    const operation = readOperation(store);

    known.members.set(`store|${operation}|${store.channel}`, { id: `${cardId}|store|${operation}|${store.channel}`, label: `${operation} ${store.channel}`, note: '', tone: classifyTone(operation), dimmed: false, icon: 'field' });
    linkStore(draft, cardId, store);
  }

  for (const request of step.requests ?? []) {
    known.members.set(`request|${request}`, { id: `${cardId}|request|${request}`, label: `request ${request}`, note: '', tone: 'plain', dimmed: false, icon: 'graphql' });
  }

  return cardId;
}

function walkTree(draft: MechanismDraft, step: MechanismStep, direction: 'up' | 'down'): string {
  const cardId = recordStep(draft, step);

  for (const child of step.next ?? []) {
    const childId = walkTree(draft, child, direction);

    addEdge(draft, direction === 'down' ? { source: cardId, target: childId, kind: 'calls' } : { source: childId, target: cardId, kind: 'calls' });
  }

  return cardId;
}

function recordTouch(draft: MechanismDraft, touch: MechanismTouch): string {
  recordSymbol(draft, touch);

  return formatSymbolCardId(touch.symbol);
}

function addMechanismLinks(draft: MechanismDraft, mechanism: Mechanism): void {
  for (const writer of mechanism.writers) {
    walkTree(draft, writer.callers, 'up');
    addEdge(draft, { source: recordTouch(draft, writer.touch), target: formatChannelCardId(writer.touch.channel), kind: 'writes' });
  }

  for (const trigger of mechanism.triggers) {
    const listenerId = recordTouch(draft, trigger.touch);

    addEdge(draft, { source: formatChannelCardId(trigger.touch.channel), target: listenerId, kind: 'reads', label: readOperation(trigger.touch) });
    trigger.flows.forEach((flow) => addEdge(draft, { source: listenerId, target: walkTree(draft, flow, 'down'), kind: 'calls' }));
  }

  for (const start of mechanism.starts) {
    walkTree(draft, start.callers, 'up');
    walkTree(draft, start.callees, 'down');
  }
}

function createCard(id: string, fields: Pick<CardModel, 'kind' | 'title' | 'tag' | 'detail' | 'region' | 'members'> & Partial<CardModel>): CardModel {
  const card: CardModel = { id, footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: measureCardHeight(fields.members.length), ...fields };

  return { ...card, width: measureCardWidth(card, MECHANISM_CARD_WIDTH) };
}

function buildTouchRow(touch: MechanismTouch, index: number): CardRow {
  return { id: `${MECHANISM_TOUCH_PREFIX}${index}|${touch.symbol}`, label: `${readOperation(touch)} ${touch.name}`, note: touch.location ?? '', tone: classifyTone(readOperation(touch)), dimmed: false, icon: 'function' };
}

function buildChannelCard(channel: MechanismChannel): CardModel {
  return createCard(formatChannelCardId(channel.channel), {
    kind: 'external', title: channel.channel, tag: channel.kind, detail: '', region: channel.kind === 'storage' ? 'database' : 'external', kindIcon: null,
    members: channel.touches.map(buildTouchRow),
  });
}

function buildSymbolCard(draft: SymbolDraft): CardModel {
  return createCard(formatSymbolCardId(draft.symbol), {
    kind: 'file', title: draft.name, tag: translate('canvas.tag.frontend'), detail: draft.location ?? '', region: 'frontend', kindIcon: 'function',
    members: [...draft.members.values()], mapTarget: draft.symbol,
  });
}

export function buildMechanismStructure(mechanism: Mechanism): LayoutStructure {
  const draft: MechanismDraft = { symbols: new Map(), edges: new Map() };

  addMechanismLinks(draft, mechanism);

  const cards = [...mechanism.channels.map(buildChannelCard), ...[...draft.symbols.values()].map(buildSymbolCard)];
  const cardIds = new Set(cards.map((card) => card.id));
  const edges = [...draft.edges.values()].filter((edge) => cardIds.has(edge.source) && cardIds.has(edge.target));
  const groups = cards.length === 0 ? [] : [{ id: 'group:mechanism', region: 'frontend' as const, label: translate('canvas.mechanism.group'), level: 0, children: [...cardIds] }];

  return { groups, cards, edges };
}

export function addRouteActions(structure: LayoutStructure, routeSymbols: ReadonlySet<string>): LayoutStructure {
  const openRoute = translate('canvas.mechanism.openRoute');
  const cards = structure.cards.map((card) => {
    if (card.mapTarget === undefined || !card.id.startsWith(MECHANISM_SYMBOL_PREFIX) || !routeSymbols.has(card.mapTarget)) {
      return card;
    }

    return { ...card, moreLabel: openRoute, expandable: true, height: measureCardHeight(card.members.length + 1) };
  });

  return { ...structure, cards };
}

export function findMechanismSymbol(targetId: string): string | undefined {
  if (targetId.startsWith(MECHANISM_SYMBOL_PREFIX)) {
    const rest = targetId.slice(MECHANISM_SYMBOL_PREFIX.length);
    const rowSplit = rest.indexOf('|store|') >= 0 ? rest.indexOf('|store|') : rest.indexOf('|request|');

    return rowSplit < 0 ? rest : rest.slice(0, rowSplit);
  }

  if (targetId.startsWith(MECHANISM_TOUCH_PREFIX)) {
    return targetId.slice(targetId.indexOf('|') + 1);
  }

  return undefined;
}

export function listMechanismBreaks(mechanism: Mechanism): string[] {
  return mechanism.breaks.map(({ touch, reason }) => (touch.location === undefined
    ? translate('canvas.mechanism.breakBare', { name: touch.name, reason: BREAK_REASONS[reason] })
    : translate('canvas.mechanism.breakLine', { name: touch.name, location: touch.location, reason: BREAK_REASONS[reason] })));
}

export function isMechanismCard(cardId: string): boolean {
  return cardId.startsWith(MECHANISM_CHANNEL_PREFIX) || cardId.startsWith(MECHANISM_SYMBOL_PREFIX) || cardId.startsWith(MECHANISM_TOUCH_PREFIX);
}

export function describeMechanismTitle(seeds: readonly string[]): string {
  const names = seeds.map(describeSeed);
  const separator = translate('canvas.listSeparator');

  return names.length > 2 ? translate('canvas.namesAndMore', { names: names.slice(0, 2).join(separator), count: names.length }) : names.join(separator);
}
