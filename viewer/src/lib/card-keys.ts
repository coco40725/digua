import type { GraphNode } from './report-model';

export type CardKind = 'page' | 'class' | 'interface' | 'file' | 'table' | 'external';

export interface CardIdentity {
  key: string;
  kind: CardKind;
  title: string;
}

const CSHARP_TYPE = /^cs:[^:]+:[A-Z]:(.+?)\.(?:#ctor|[^.(#]+)(?:\(|#|$)/;

function resolveCsharpCard(symbolId: string): CardIdentity | undefined {
  const typeName = CSHARP_TYPE.exec(symbolId)?.[1];

  if (typeName === undefined) {
    return undefined;
  }

  const title = typeName.split('.').at(-1) ?? typeName;

  return { key: `cs:${typeName}`, kind: /^I[A-Z]/.test(title) ? 'interface' : 'class', title };
}

export function resolveCard(symbolId: string, node: GraphNode | undefined): CardIdentity {
  if (symbolId.startsWith('table:')) {
    return { key: symbolId, kind: 'table', title: symbolId.slice('table:'.length) };
  }

  if (symbolId.startsWith('external:')) {
    return { key: symbolId, kind: 'external', title: symbolId.slice('external:'.length) };
  }

  if (node?.layer === 'page') {
    return { key: symbolId, kind: 'page', title: node.entrypoint?.route ?? node.name };
  }

  if (symbolId.startsWith('ts:')) {
    const path = symbolId.split(':')[1] ?? symbolId;

    return { key: `ts:${path}`, kind: 'file', title: path.split('/').at(-1) ?? path };
  }

  return resolveCsharpCard(symbolId) ?? { key: symbolId, kind: 'class', title: node?.name ?? symbolId };
}

export function formatMemberName(symbolId: string, node: GraphNode | undefined): string {
  if (node !== undefined && !node.name.startsWith('cs:')) {
    return node.name.split('.').at(-1) ?? node.name;
  }

  const member = /^cs:[^:]+:[A-Z]:[^(#]*\.([^.(#]+)/.exec(symbolId)?.[1];

  return member ?? symbolId.split(':').at(-1) ?? symbolId;
}

const memberIndexes = new WeakMap<readonly GraphNode[], Map<string, string>>();

function mapMemberSymbols(nodes: readonly GraphNode[]): Map<string, string> {
  const known = memberIndexes.get(nodes);

  if (known !== undefined) {
    return known;
  }

  const symbolsByMember = new Map<string, string>();

  for (const node of nodes) {
    const memberKey = `${resolveCard(node.id, node).key}#${formatMemberName(node.id, node)}`;

    if (!symbolsByMember.has(memberKey)) {
      symbolsByMember.set(memberKey, node.id);
    }
  }

  memberIndexes.set(nodes, symbolsByMember);

  return symbolsByMember;
}

export function findMemberSymbol(nodes: readonly GraphNode[], classKey: string, member: string): string | undefined {
  return mapMemberSymbols(nodes).get(`${classKey}#${member}`);
}
