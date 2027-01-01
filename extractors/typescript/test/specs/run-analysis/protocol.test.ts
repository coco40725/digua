import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const EXTRACTOR_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function runMain(requestText: string): ReturnType<typeof spawnSync> {
  return spawnSync(process.execPath, [path.join(EXTRACTOR_ROOT, 'src/main.ts')], { input: requestText, encoding: 'utf8' });
}

describe('功能：執行和取消分析', () => {
  describe('規則：專案裡沒有前端程式時，分析照樣完成', () => {
    test('空的資料夾正常結束，前端的清單是空的', () => {
      const emptyRoot = fs.mkdtempSync(path.join(EXTRACTOR_ROOT, 'node_modules', '.empty-'));
      const outcome = runMain(JSON.stringify({ protocol_version: 1, repository_root: emptyRoot, revision: 'abc' }));

      fs.rmSync(emptyRoot, { recursive: true });

      assert.equal(outcome.status, 0);
      assert.deepEqual(JSON.parse(String(outcome.stdout)).symbols, []);
    });
  });
});
