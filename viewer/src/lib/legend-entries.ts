export type LegendMark =
  | 'badge-added' | 'badge-modified' | 'badge-removed'
  | 'line-calls' | 'line-writes' | 'line-reads' | 'line-upstream' | 'line-downstream';

export interface LegendGroup {
  title: string;
  entries: { mark: LegendMark; label: string }[];
}

const LINE_GROUP: LegendGroup = { title: '連線', entries: [{ mark: 'line-calls', label: '呼叫、請求' }, { mark: 'line-writes', label: '寫入資料表' }, { mark: 'line-reads', label: '讀取資料表' }, { mark: 'line-downstream', label: '下游（選取後）' }, { mark: 'line-upstream', label: '上游（選取後）' }] };

const REVIEW_GROUPS: LegendGroup[] = [
  { title: '卡片', entries: [{ mark: 'badge-added', label: '新增' }, { mark: 'badge-modified', label: '修改' }, { mark: 'badge-removed', label: '刪除' }] },
  LINE_GROUP,
];

const ARCHITECTURE_GROUPS: LegendGroup[] = [LINE_GROUP];

export function listLegendGroups(mode: 'review' | 'architecture'): LegendGroup[] {
  return mode === 'architecture' ? ARCHITECTURE_GROUPS : REVIEW_GROUPS;
}
