import { translate } from '../i18n/translate';
import type { LayoutGroup } from '../view-data/layout-groups';

export interface FocusExpansion {
  name: string;
  detail: string;
}

export interface ExpansionFrameRequest {
  expansions: ReadonlyMap<string, FocusExpansion>;
  ownerByGroupCard: ReadonlyMap<string, string>;
}

type FrameChild = LayoutGroup | string;

function stackChild(child: FrameChild): FrameChild {
  return typeof child === 'string' ? child : stackFrame(child);
}

function stackFrame(frame: LayoutGroup): LayoutGroup {
  return { id: frame.id, region: frame.region, label: frame.label, hint: frame.hint, level: frame.level + 1, children: frame.children.map(stackChild) };
}

function findFirstLeaf(child: FrameChild): string | undefined {
  if (typeof child === 'string') {
    return child;
  }

  return child.children.map(findFirstLeaf).find((leaf) => leaf !== undefined);
}

function findOwner(child: FrameChild, request: ExpansionFrameRequest): string | undefined {
  if (typeof child === 'string') {
    return request.ownerByGroupCard.get(child);
  }

  return child.anchorId === undefined ? undefined : child.depthKey;
}

function groupByOwner(children: readonly FrameChild[], request: ExpansionFrameRequest): Map<string, FrameChild[]> {
  const byOwner = new Map<string, FrameChild[]>();

  for (const child of children) {
    const owner = findOwner(child, request);

    if (owner !== undefined && request.expansions.has(owner)) {
      byOwner.set(owner, [...(byOwner.get(owner) ?? []), child]);
    }
  }

  return new Map([...byOwner].filter(([, owned]) => owned.length >= 2));
}

function createExpansionFrame(region: LayoutGroup['region'], owner: string, owned: readonly FrameChild[], expansion: FocusExpansion): LayoutGroup {
  return {
    id: `group:focus-expansion:${owner}`,
    region,
    label: translate('canvas.focus.expansionFrame', { name: expansion.name, detail: expansion.detail }),
    hint: translate('canvas.focus.expansionHint', { name: expansion.name }),
    level: 1,
    depthKey: owner,
    anchorId: findFirstLeaf(owned[0] ?? ''),
    children: owned.map(stackChild),
  };
}

export function wrapExpansionFrames(regionGroup: LayoutGroup, request: ExpansionFrameRequest): LayoutGroup {
  const byOwner = groupByOwner(regionGroup.children, request);
  const placed = new Set<string>();
  const children = regionGroup.children.flatMap((child): FrameChild[] => {
    const owner = findOwner(child, request);
    const owned = owner === undefined ? undefined : byOwner.get(owner);

    if (owner === undefined || owned === undefined) {
      return [child];
    }

    if (placed.has(owner)) {
      return [];
    }

    placed.add(owner);

    return [createExpansionFrame(regionGroup.region, owner, owned, request.expansions.get(owner) ?? { name: owner, detail: '' })];
  });

  return { ...regionGroup, children };
}
