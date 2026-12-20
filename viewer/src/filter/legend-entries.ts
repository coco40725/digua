import { translate } from '../i18n/translate';
export type LegendMark =
  | 'badge-added' | 'badge-modified' | 'badge-removed'
  | 'line-calls' | 'line-references' | 'line-writes' | 'line-runs'
  | 'line-upstream' | 'line-downstream'
  | 'dependency-plain' | 'dependency-external' | 'dependency-violation' | 'cell-cycle'
  | 'relation-one' | 'relation-zero-or-one' | 'relation-zero-or-many';

export interface LegendGroup {
  title: string;
  entries: { mark: LegendMark; label: string }[];
}

const TRACE_GROUP: LegendGroup = { title: translate('canvas.legend.whenSelected'), entries: [{ mark: 'line-downstream', label: translate('canvas.legend.downstream') }, { mark: 'line-upstream', label: translate('canvas.legend.upstream') }] };

const FLOW_LINE_GROUP: LegendGroup = {
  title: translate('canvas.legend.lines'),
  entries: [
    { mark: 'line-calls', label: translate('canvas.legend.calls') },
    { mark: 'line-references', label: translate('canvas.legend.references') },
    { mark: 'line-writes', label: translate('canvas.legend.writes') },
    { mark: 'line-runs', label: translate('canvas.legend.runs') },
  ],
};

const REVIEW_GROUPS: LegendGroup[] = [
  {
    title: translate('canvas.legend.cards'),
    entries: [{ mark: 'badge-added', label: translate('common.change.added') }, { mark: 'badge-modified', label: translate('common.change.modified') }, { mark: 'badge-removed', label: translate('common.change.removed') }],
  },
  FLOW_LINE_GROUP,
  TRACE_GROUP,
];

const ARCHITECTURE_GROUPS: LegendGroup[] = [FLOW_LINE_GROUP, TRACE_GROUP];

const DEPENDENCY_ISSUE_ENTRIES: LegendGroup['entries'] = [
  { mark: 'dependency-external', label: translate('canvas.dependency.legend.external') },
  { mark: 'dependency-violation', label: translate('canvas.dependency.legend.violation') },
  { mark: 'cell-cycle', label: translate('canvas.dependency.legend.cycle') },
];

const DEPENDENCY_GROUPS: LegendGroup[] = [
  TRACE_GROUP,
  {
    title: translate('canvas.legend.lines'),
    entries: [
      { mark: 'dependency-plain', label: translate('canvas.dependency.legend.plain') },
      ...DEPENDENCY_ISSUE_ENTRIES,
    ],
  },
];

const EXPLORER_GROUPS: LegendGroup[] = [
  TRACE_GROUP,
  {
    title: translate('canvas.legend.lines'),
    entries: DEPENDENCY_ISSUE_ENTRIES,
  },
];

const SCHEMA_GROUPS: LegendGroup[] = [
  {
    title: translate('canvas.legend.relationEnds'),
    entries: [
      { mark: 'relation-one', label: translate('canvas.legend.relationOne') },
      { mark: 'relation-zero-or-one', label: translate('canvas.legend.relationZeroOrOne') },
      { mark: 'relation-zero-or-many', label: translate('canvas.legend.relationZeroOrMany') },
    ],
  },
];

export type LegendView = 'review' | 'architecture' | 'dependencies' | 'dependency-explorer' | 'schema';

export function listLegendGroups(view: LegendView): LegendGroup[] {
  if (view === 'schema') {
    return SCHEMA_GROUPS;
  }

  if (view === 'dependencies') {
    return DEPENDENCY_GROUPS;
  }

  if (view === 'dependency-explorer') {
    return EXPLORER_GROUPS;
  }

  return view === 'architecture' ? ARCHITECTURE_GROUPS : REVIEW_GROUPS;
}
