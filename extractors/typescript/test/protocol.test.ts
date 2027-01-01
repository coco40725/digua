import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { FIXTURE_ROOT, loadFixtureSnapshot } from './fixture-snapshot.ts';

const EXTRACTOR_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = path.resolve(EXTRACTOR_ROOT, '../../schemas/snapshot.schema.json');

function runMain(requestText: string): ReturnType<typeof spawnSync> {
  return spawnSync(process.execPath, [path.join(EXTRACTOR_ROOT, 'src/main.ts')], { input: requestText, encoding: 'utf8' });
}

describe('不是規則：格式契約', () => {
  test('the snapshot matches the published JSON schema', () => {
    const validate = new Ajv2020({ allErrors: true }).compile(JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8')));

    assert.ok(validate(loadFixtureSnapshot()), JSON.stringify(validate.errors));
  });

  test('a valid request prints the snapshot on stdout', () => {
    const outcome = runMain(JSON.stringify({ protocol_version: 1, repository_root: FIXTURE_ROOT, revision: 'abc' }));

    assert.equal(outcome.status, 0);
    assert.equal(JSON.parse(String(outcome.stdout)).revision, 'abc');
  });

  test('an unsupported protocol version fails without output', () => {
    const outcome = runMain(JSON.stringify({ protocol_version: 2, repository_root: FIXTURE_ROOT, revision: 'abc' }));

    assert.equal(outcome.status, 1);
    assert.equal(outcome.stdout, '');
  });
});
