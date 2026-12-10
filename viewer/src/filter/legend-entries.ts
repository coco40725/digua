import { translate } from '../i18n/translate';
export type LegendMark =
  | 'badge-added' | 'badge-modified' | 'badge-removed'
  | 'line-calls' | 'line-references' | 'line-requests' | 'line-renders' | 'line-implements' | 'line-reads' | 'line-writes' | 'line-maps'
  | 'line-upstream' | 'line-downstream'
  | 'dependency-plain' | 'dependency-external' | 'dependency-violation' | 'cell-cycle' | 'cell-cut'
  | 'cell-plain' | 'cell-outside' | 'cell-violation';

export interface LegendGroup {
  title: string;
  entries: { mark: LegendMark; label: string }[];
}

const TRACE_GROUP: LegendGroup = { title: translate('canvas.legend.whenSelected'), entries: [{ mark: 'line-downstream', label: translate('canvas.legend.downstream') }, { mark: 'line-upstream', label: translate('canvas.legend.upstream') }] };

const SHARED_LINES: LegendGroup['entries'] = [
  { mark: 'line-calls', label: translate('canvas.legend.calls') },
  { mark: 'line-references', label: translate('canvas.legend.references') },
  { mark: 'line-requests', label: translate('canvas.legend.requests') },
  { mark: 'line-reads', label: translate('canvas.legend.reads') },
  { mark: 'line-writes', label: translate('canvas.legend.writes') },
  { mark: 'line-maps', label: translate('canvas.legend.maps') },
];

const REVIEW_LINE_GROUP: LegendGroup = {
  title: translate('canvas.legend.lines'),
  entries: [...SHARED_LINES.slice(0, 3), { mark: 'line-renders', label: translate('canvas.legend.renders') }, { mark: 'line-implements', label: translate('canvas.legend.implements') }, ...SHARED_LINES.slice(3)],
};

const REVIEW_GROUPS: LegendGroup[] = [
  {
    title: translate('canvas.legend.cards'),
    entries: [{ mark: 'badge-added', label: translate('common.change.added') }, { mark: 'badge-modified', label: translate('common.change.modified') }, { mark: 'badge-removed', label: translate('common.change.removed') }],
  },
  REVIEW_LINE_GROUP,
  TRACE_GROUP,
];

const ARCHITECTURE_GROUPS: LegendGroup[] = [{ title: translate('canvas.legend.lines'), entries: SHARED_LINES }, TRACE_GROUP];

const DEPENDENCY_GROUPS: LegendGroup[] = [{
  title: translate('canvas.legend.lines'),
  entries: [
    { mark: 'dependency-plain', label: translate('canvas.dependency.legend.plain') },
    { mark: 'dependency-external', label: translate('canvas.dependency.legend.external') },
    { mark: 'dependency-violation', label: translate('canvas.dependency.legend.violation') },
    { mark: 'cell-cycle', label: translate('canvas.dependency.legend.cycle') },
    { mark: 'cell-cut', label: translate('canvas.dependency.legend.cut') },
  ],
}];

const MATRIX_GROUPS: LegendGroup[] = [{
  title: translate('canvas.legend.cells'),
  entries: [
    { mark: 'cell-plain', label: translate('canvas.dependency.legend.cellPlain') },
    { mark: 'cell-outside', label: translate('canvas.dependency.legend.cellOutside') },
    { mark: 'cell-cycle', label: translate('canvas.dependency.legend.cellCycle') },
    { mark: 'cell-cut', label: translate('canvas.dependency.legend.cellCut') },
    { mark: 'cell-violation', label: translate('canvas.dependency.legend.cellViolation') },
  ],
}];

export type LegendView = 'review' | 'architecture' | 'dependencies' | 'dependency-matrix';

export function listLegendGroups(view: LegendView): LegendGroup[] {
  if (view === 'dependencies') {
    return DEPENDENCY_GROUPS;
  }

  if (view === 'dependency-matrix') {
    return MATRIX_GROUPS;
  }

  return view === 'architecture' ? ARCHITECTURE_GROUPS : REVIEW_GROUPS;
}
