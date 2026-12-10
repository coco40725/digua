import { useI18n } from 'vue-i18n';
import { computed, type ComputedRef } from 'vue';
import { listCutSiteLines } from '../filter/cycle-break-text';
import type { DependencyLevelView } from '../filter/dependency-level';
import type { BreakEdge, DependencyEdge, SystemUseKind } from '../view-data/architecture';
import { findNode } from '../view-data/lookups';
import type { ViewData } from '../view-data/view-data';

const KIND_ORDER: readonly SystemUseKind[] = ['calls', 'requests', 'references', 'implements', 'overrides', 'reads', 'writes', 'maps'];

export function useDependencyText(report: ViewData, level: ComputedRef<DependencyLevelView | undefined>) {
  const { t } = useI18n();
  const dependencies = report.architecture?.dependencies;
  const namesById = new Map([...(dependencies?.units ?? []), ...(dependencies?.externals ?? [])].map((end) => [end.id, end.name]));
  const describeName = (endId: string) => namesById.get(endId) ?? endId;
  const describeMemberName = (symbolId: string) => findNode(report, symbolId)?.member ?? symbolId.split(':').at(-1) ?? symbolId;
  const cutsByPair = computed((): ReadonlyMap<string, BreakEdge> => new Map((level.value?.cycleBreaks ?? []).flatMap((cycleBreak) => cycleBreak.edges).map((cut) => [`${cut.from}->${cut.to}`, cut])));

  function listKinds(edge: DependencyEdge): string[] {
    return KIND_ORDER.flatMap((kind) => (edge.kinds[kind] === undefined ? [] : [t(`canvas.dependency.kind.${kind}`, { count: edge.kinds[kind] })]));
  }

  function describeEdgeTitle(edge: DependencyEdge): string {
    const notes = edge.violation === true ? [t('canvas.dependency.edgeViolation')] : [];

    return [t('canvas.dependency.edgeTitle', { from: describeName(edge.from), to: describeName(edge.to), count: edge.count }, edge.count), listKinds(edge).join(' · '), ...notes].join('\n');
  }

  function listCutLines(edge: DependencyEdge): string[] {
    const cut = cutsByPair.value.get(`${edge.from}->${edge.to}`);

    return cut === undefined ? [] : listCutSiteLines(cut, describeMemberName);
  }

  function describeCellTitle(edge: DependencyEdge): string {
    return [describeEdgeTitle(edge), ...listCutLines(edge)].join('\n');
  }

  return { describeName, describeEdgeTitle, describeCellTitle, listKinds, listCutLines };
}
