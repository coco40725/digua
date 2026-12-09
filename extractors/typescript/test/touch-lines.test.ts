import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractInlineProject } from './inline-snapshot.ts';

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

test('a JSX element is touched by every line of its opening tag', () => {
  assert.deepEqual(readTouchLines('ts:src/Sections.tsx:Sections'), [11, 12, 13, 14, 15]);
});

test('a hook is touched by its call and by the lines using its result, one variable further', () => {
  assert.deepEqual(readTouchLines('ts:src/useSummary.ts:useSummary'), [6, 7, 13, 14]);
});

test('a line using another hook result does not touch an unrelated hook', () => {
  assert.deepEqual(readTouchLines('ts:src/useTables.ts:useTables'), [8, 12]);
});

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

test('a value passed into another call belongs to that call, not to the hook it came from', () => {
  const touchLines = PASSED_ON.edges.find((edge) => edge.from === 'ts:src/Panel.tsx:Panel' && edge.to === 'ts:src/useMachines.ts:useMachines')?.evidence?.touch_lines;

  assert.deepEqual(touchLines, [5, 6, 10]);
});
