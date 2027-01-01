import { describe, expect, it } from 'vitest';
import { listExtractSteps, listStageSteps, parseAnalysisStatus } from '../../start/start-page';

describe('功能：執行和取消分析', () => {
  describe('規則：分析到一半可以取消，留在起始頁，馬上能再分析一次', () => {
    it('按下取消、還沒停下來之前，狀態仍是執行中', () => {
      const status = parseAnalysisStatus('{"state":"running","title":"orders","stage":"extract_head","canceling":true}');

      expect(status).toMatchObject({ state: 'running', canceling: true });
    });
  });

  describe('規則：分析失敗時，畫面寫出原因', () => {
    it('伺服器說某個名字不是 commit，畫面拿得到這句話', () => {
      const status = parseAnalysisStatus('{"state":"failed","title":"broken","message":"no-such-branch is not a commit"}');

      expect(status).toEqual({ state: 'failed', title: 'broken', stage: null, steps: [], step: null, message: 'no-such-branch is not a commit', reused: false, architectureOnly: false, canceling: false });
    });
  });

  describe('規則：分析時列出每一步，做完的、正在做的、還沒做的分得出來', () => {
    it('正在讀 base 的程式，前兩步算做完，後兩步還在等', () => {
      const states = listStageSteps('extract_base').map((step) => step.state);

      expect(states).toEqual(['done', 'done', 'current', 'waiting', 'waiting']);
      expect(listStageSteps(null).every((step) => step.state === 'waiting')).toBe(true);
    });

    it('正在跑 C# extractor，匯出檔案算做完，TypeScript 還在等', () => {
      const status = parseAnalysisStatus('{"state":"running","title":"系統架構：main","stage":"extract_head","steps":["export","csharp","typescript"],"step":"csharp","architecture_only":true}');
      const substeps = listExtractSteps(status.steps, status.step);

      expect(substeps.map((step) => step.label)).toEqual(['匯出這個版本的檔案', '跑 C# extractor（會先 build 專案）', '跑 TypeScript extractor']);
      expect(substeps.map((step) => step.state)).toEqual(['done', 'current', 'waiting']);
    });

    it('還在找 commit 時，不列子步驟', () => {
      const status = parseAnalysisStatus('{"state":"running","title":"main → feature","stage":"resolve"}');

      expect(listExtractSteps(status.steps, status.step)).toEqual([]);
    });

    it('只看架構時只有四步，沒有「讀 base 的程式」', () => {
      const status = parseAnalysisStatus('{"state":"running","title":"系統架構：main","stage":"extract_head","architecture_only":true}');
      const steps = listStageSteps(status.stage, status.architectureOnly);

      expect(steps.map((step) => step.key)).toEqual(['fetch', 'resolve', 'extract_head', 'compose']);
      expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'current', 'waiting']);
    });
  });
});
