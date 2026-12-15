import { useI18n } from 'vue-i18n';
import type { DependencyEdge, SystemUseKind } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';

const KIND_ORDER: readonly SystemUseKind[] = ['calls', 'requests', 'references', 'implements', 'overrides', 'reads', 'writes', 'maps', 'runs'];

export function useDependencyText(report: ViewData) {
  const { t } = useI18n();
  const dependencies = report.architecture?.dependencies;
  const namesById = new Map([...(dependencies?.units ?? []), ...(dependencies?.externals ?? [])].map((end) => [end.id, end.name]));
  const describeName = (endId: string) => namesById.get(endId) ?? endId;

  function listKinds(edge: DependencyEdge): string[] {
    return KIND_ORDER.flatMap((kind) => (edge.kinds[kind] === undefined ? [] : [t(`canvas.dependency.kind.${kind}`, { count: edge.kinds[kind] })]));
  }

  function describeEdgeTitle(edge: DependencyEdge): string {
    const notes = edge.violation === true ? [t('canvas.dependency.edgeViolation')] : [];

    return [t('canvas.dependency.edgeTitle', { from: describeName(edge.from), to: describeName(edge.to), count: edge.count }, edge.count), listKinds(edge).join(' · '), ...notes].join('\n');
  }

  return { describeEdgeTitle, describeCellTitle: describeEdgeTitle };
}
