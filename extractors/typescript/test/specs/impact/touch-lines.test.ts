import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractInlineProject } from '../../inline-snapshot.ts';

const PAGE = [
  "import { useSummary } from './useSummary.ts';",
  "import { useTables } from './useTables.ts';",
  "import { Sections } from './Sections.tsx';",
  '',
  'export function Page() {',
  '  const summary = useSummary();',
  '  const shown = { retry: summary.retry };',
  '  const tables = useTables();',
  '',
  '  return (',
  '    <Sections',
  '      rows={tables.rows}',
  '      onRetry={summary.retry}',
  '      fallback={shown.retry}',
  '    />',
  '  );',
  '}',
].join('\n');

const SNAPSHOT = extractInlineProject({
  'src/useSummary.ts': 'export function useSummary() { return { retry: () => 1 }; }\n',
  'src/useTables.ts': 'export function useTables() { return { rows: [1] }; }\n',
  'src/Sections.tsx': 'export function Sections(props: { rows: number[]; onRetry: () => number; fallback: () => number }) { return <main>{props.rows.length}</main>; }\n',
  'src/Page.tsx': PAGE,
});

function readTouchLines(target: string): number[] | undefined {
  return SNAPSHOT.edges.find((edge) => edge.from === 'ts:src/Page.tsx:Page' && edge.to === target)?.evidence?.touch_lines;
}

const PASSED_ON = extractInlineProject({
  'src/useMachines.ts': 'export function useMachines() { return { ids: [1] }; }\n',
  'src/useReport.ts': 'export function useReport(ids: number[]) { return { retry: () => ids.length }; }\n',
  'src/Panel.tsx': [
    "import { useMachines } from './useMachines.ts';",
    "import { useReport } from './useReport.ts';",
    '',
    'export function Panel() {',
    '  const machines = useMachines();',
    '  const report = useReport(machines.ids);',
    '',
    '  return (',
    '    <button onClick={report.retry}>',
    '      {machines.ids.length}',
    '    </button>',
    '  );',
    '}',
  ].join('\n'),
});

describe('功能：追出改動影響到哪裡', () => {
  describe('規則：前端會記下每個呼叫和元件用在哪幾行，改到那幾行才算碰到它', () => {
    test('區塊元件的開頭標籤佔五行，五行都算', () => {
      assert.deepEqual(readTouchLines('ts:src/Sections.tsx:Sections'), [11, 12, 13, 14, 15]);
    });

    test('hook 的結果存進變數、再放進另一個物件，用到的行都算', () => {
      assert.deepEqual(readTouchLines('ts:src/useSummary.ts:useSummary'), [6, 7, 13, 14]);
    });

    test('只用到表格資料的那一行，不算碰到摘要的 hook', () => {
      assert.deepEqual(readTouchLines('ts:src/useTables.ts:useTables'), [8, 12]);
    });

    test('機台編號傳給報表 hook 之後，用報表結果的那一行不算碰到機台', () => {
      const touchLines = PASSED_ON.edges.find((edge) => edge.from === 'ts:src/Panel.tsx:Panel' && edge.to === 'ts:src/useMachines.ts:useMachines')?.evidence?.touch_lines;

      assert.deepEqual(touchLines, [5, 6, 10]);
    });
  });
});
