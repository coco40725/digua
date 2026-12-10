import type { CardModel, RegionBox } from '../view-data/card-model';
import { readCardWidth } from './card-width';
import type { ElkNodeJson } from './elk-graph';
import type { Arrangement } from './elk-variants';
import type { LayoutGroup } from '../view-data/layout-groups';

export interface LaidOutCanvas {
  cards: CardModel[];
  regions: RegionBox[];
  routes: Map<string, { x: number; y: number }[]>;
  arrangement?: Arrangement;
}

function mapNodesById(node: ElkNodeJson, nodesById: Map<string, ElkNodeJson>): void {
  nodesById.set(node.id, node);
  node.children?.forEach((child) => mapNodesById(child, nodesById));
}

function collectGroups(groups: readonly LayoutGroup[]): LayoutGroup[] {
  return groups.flatMap((group) => [group, ...collectGroups(group.children.filter((child): child is LayoutGroup => typeof child !== 'string'))]);
}

function readRoutes(root: ElkNodeJson): Map<string, { x: number; y: number }[]> {
  return new Map((root.edges ?? []).flatMap((edge) => {
    const section = edge.sections?.[0];

    return section ? [[edge.id, [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]] as const] : [];
  }));
}

export function readElkLayout(root: ElkNodeJson, groups: readonly LayoutGroup[], cards: readonly CardModel[]): LaidOutCanvas {
  const nodesById = new Map<string, ElkNodeJson>();

  mapNodesById(root, nodesById);

  const regions = collectGroups(groups).map((group) => {
    const node = nodesById.get(group.id);

    return { region: group.region, key: group.id, label: group.label, hint: group.hint, level: group.level, toggleKey: group.toggleKey, caption: group.caption, depthKey: group.depthKey, anchorId: group.anchorId, x: node?.x ?? 0, y: node?.y ?? 0, width: node?.width ?? 0, height: node?.height ?? 0, empty: group.children.length === 0 };
  });
  const placed = cards.map((card) => ({ ...card, x: nodesById.get(card.id)?.x ?? 0, y: nodesById.get(card.id)?.y ?? 0, width: nodesById.get(card.id)?.width ?? readCardWidth(card) }));

  return { cards: placed, regions, routes: readRoutes(root) };
}
