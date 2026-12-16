import { findCard, findNode, listNodes, listReviewNodes } from './lookups';
import type { ViewCard, ViewData } from './view-data';

export type { CardKind } from './view-data';

export type CardIdentity = ViewCard;

export function resolveCard(report: ViewData, symbolId: string): CardIdentity {
  const node = findNode(report, symbolId);
  const card = node === undefined ? undefined : findCard(report, node.card);

  return card ?? { key: symbolId, kind: 'class', title: symbolId, region: 'backend' };
}

export function formatMemberName(report: ViewData, symbolId: string): string {
  return findNode(report, symbolId)?.member ?? symbolId.split(':').at(-1) ?? symbolId;
}

const memberIndexes = new WeakMap<ViewData, Map<string, string>>();

function mapMemberSymbols(report: ViewData): Map<string, string> {
  const known = memberIndexes.get(report);

  if (known !== undefined) {
    return known;
  }

  const symbolsByMember = new Map<string, string>();

  for (const node of [...listReviewNodes(report), ...listNodes(report)]) {
    const memberKey = `${node.card}#${node.member}`;

    if (!symbolsByMember.has(memberKey)) {
      symbolsByMember.set(memberKey, node.id);
    }
  }

  memberIndexes.set(report, symbolsByMember);

  return symbolsByMember;
}

export function findMemberSymbol(report: ViewData, classKey: string, member: string): string | undefined {
  return mapMemberSymbols(report).get(`${classKey}#${member}`);
}
