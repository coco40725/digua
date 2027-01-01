import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import ts from 'typescript';
import { computeBodyHash } from '../../../src/collectors/body-hasher.ts';

function hashSource(sourceText: string): string {
  const sourceFile = ts.createSourceFile('fixture.tsx', sourceText, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX);
  const firstStatement = sourceFile.statements[0];

  assert.ok(firstStatement);

  return computeBodyHash([firstStatement]);
}

describe('功能：追出改動影響到哪裡', () => {
  describe('規則：前端只改空白或註解不算改動，改到內容才算', () => {
    test('同一個函式只多了換行和一行註解，判定沒改', () => {
      const original = hashSource('function a() { return <b>hi  there</b>; }');
      const reformatted = hashSource('function a() {\n  // note\n  return <b>\n    hi there\n  </b>;\n}');

      assert.equal(reformatted, original);
    });

    test('回傳值從 1 改成 2，判定有改', () => {
      assert.notEqual(hashSource('function a() { return 1; }'), hashSource('function a() { return 2; }'));
    });
  });
});
