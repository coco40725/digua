export type LegendMark =
  | 'badge-added' | 'badge-modified' | 'badge-removed'
  | 'line-calls' | 'line-references' | 'line-requests' | 'line-renders' | 'line-implements' | 'line-reads' | 'line-writes' | 'line-maps'
  | 'line-upstream' | 'line-downstream';

export interface LegendGroup {
  title: string;
  entries: { mark: LegendMark; label: string }[];
}

const TRACE_GROUP: LegendGroup = { title: '選取後', entries: [{ mark: 'line-downstream', label: '下游' }, { mark: 'line-upstream', label: '上游' }] };

const SHARED_LINES: LegendGroup['entries'] = [
  { mark: 'line-calls', label: '呼叫' },
  { mark: 'line-references', label: '引用值（常數、GraphQL 文件）' },
  { mark: 'line-requests', label: '前端打後端' },
  { mark: 'line-reads', label: '讀取' },
  { mark: 'line-writes', label: '寫入' },
  { mark: 'line-maps', label: 'DbSet 對應資料表' },
];

const REVIEW_LINE_GROUP: LegendGroup = { title: '連線', entries: [...SHARED_LINES.slice(0, 3), { mark: 'line-renders', label: '畫出元件' }, { mark: 'line-implements', label: '實作、覆寫' }, ...SHARED_LINES.slice(3)] };

const REVIEW_GROUPS: LegendGroup[] = [
  { title: '卡片', entries: [{ mark: 'badge-added', label: '新增' }, { mark: 'badge-modified', label: '修改' }, { mark: 'badge-removed', label: '刪除' }] },
  REVIEW_LINE_GROUP,
  TRACE_GROUP,
];

const ARCHITECTURE_GROUPS: LegendGroup[] = [{ title: '連線', entries: SHARED_LINES }, TRACE_GROUP];

export function listLegendGroups(mode: 'review' | 'architecture'): LegendGroup[] {
  return mode === 'architecture' ? ARCHITECTURE_GROUPS : REVIEW_GROUPS;
}
