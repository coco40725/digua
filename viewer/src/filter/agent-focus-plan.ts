import type { AgentFocus, FocusPick } from '../view-data/agent-focus';
import { findCard, findClass, findNode } from '../view-data/lookups';
import type { ViewData, ViewNode } from '../view-data/view-data';
import type { TraceDirection } from './edge-trace';

export interface AgentFocusPlan {
  starts: Map<string, TraceDirection>;
  expandedCards: Set<string>;
  shown: Set<string>;
  primaryCardId?: string;
}

export interface AgentRestriction {
  focus: AgentFocus;
  shown: ReadonlySet<string>;
  expanded: ReadonlySet<string>;
}

interface FocusSpot {
  cardId: string;
  rowId?: string;
}

const CLASS_PREFIX = 'class:';
const PLAIN_CARD_KINDS = new Set(['table', 'external']);

function locatePage(report: ViewData, node: ViewNode): FocusSpot | undefined {
  const route = node.entrypoint?.route;
  const entry = report.architecture?.map.entrypoints?.find((candidate) => candidate.kind === 'page' && candidate.label === route);

  return entry && { cardId: `${CLASS_PREFIX}${entry.class}`, rowId: `${entry.class}#${entry.member}` };
}

function locateCard(report: ViewData, cardKey: string): FocusSpot | undefined {
  const card = findCard(report, cardKey);

  if (card === undefined) {
    return undefined;
  }

  if (PLAIN_CARD_KINDS.has(card.kind)) {
    return { cardId: card.key };
  }

  if (card.kind === 'page') {
    const pageNode = findNode(report, card.key);

    return pageNode && locatePage(report, pageNode);
  }

  return findClass(report, card.key) && { cardId: `${CLASS_PREFIX}${card.key}` };
}

function locateMember(report: ViewData, nodeId: string): FocusSpot | undefined {
  const node = findNode(report, nodeId);
  const card = node && findCard(report, node.card);

  if (node === undefined || card === undefined) {
    return undefined;
  }

  if (card.kind === 'page') {
    return locatePage(report, node);
  }

  const spot = locateCard(report, card.key);

  return spot && (PLAIN_CARD_KINDS.has(card.kind) ? spot : { ...spot, rowId: `${card.key}#${node.member}` });
}

function locatePick(report: ViewData, pick: FocusPick): FocusSpot | undefined {
  return pick.member === undefined ? locateCard(report, pick.card) : locateMember(report, pick.member);
}

function listSpotIds(spot: FocusSpot): string[] {
  return spot.rowId === undefined ? [spot.cardId] : [spot.cardId, spot.rowId];
}

function listWholeCards(cardSpots: readonly FocusSpot[], allSpots: readonly FocusSpot[]): Set<string> {
  const cardsWithRows = new Set(allSpots.filter((spot) => spot.rowId !== undefined).map((spot) => spot.cardId));

  return new Set(cardSpots.map((spot) => spot.cardId).filter((cardId) => cardId.startsWith(CLASS_PREFIX) && !cardsWithRows.has(cardId)));
}

export function buildAgentFocusPlan(report: ViewData, focus: AgentFocus): AgentFocusPlan {
  const cardSpots = focus.cards.flatMap((cardKey) => locateCard(report, cardKey) ?? []);
  const memberSpots = focus.members.flatMap((nodeId) => locateMember(report, nodeId) ?? []);
  const pickSpots = focus.selected.flatMap((pick) => locatePick(report, pick) ?? []);
  const allSpots = [...cardSpots, ...memberSpots, ...pickSpots];
  const shown = new Set(allSpots.flatMap(listSpotIds));
  const startSpots = pickSpots.length > 0 ? pickSpots : cardSpots.slice(0, 1);
  const starts = new Map(startSpots.map((spot): [string, TraceDirection] => [spot.rowId ?? spot.cardId, 'both']));

  return { starts, expandedCards: listWholeCards(cardSpots, allSpots), shown, primaryCardId: startSpots[0]?.cardId };
}
