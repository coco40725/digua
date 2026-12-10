import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';
import { computeBodyHash } from '../src/collectors/body-hasher.ts';

function hashSource(sourceText: string): string {
  const sourceFile = ts.createSourceFile('fixture.tsx', sourceText, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX);
  const firstStatement = sourceFile.statements[0];

  assert.ok(firstStatement);

  return computeBodyHash([firstStatement]);
}

test('whitespace and comments do not change the hash', () => {
  const original = hashSource('function a() { return <b>hi  there</b>; }');
  const reformatted = hashSource('function a() {\n  // note\n  return <b>\n    hi there\n  </b>;\n}');

  assert.equal(reformatted, original);
});

test('changing a token changes the hash', () => {
  assert.notEqual(hashSource('function a() { return 1; }'), hashSource('function a() { return 2; }'));
});
