import { describe, expect, it } from 'vitest';
import { findCommonPrefix, shortenMatrixName } from './matrix-names';

describe('共同前綴與簡化檔名', () => {
  it('一半以上的名字用同一段開頭（不分大小寫），就把那段當共同前綴', () => {
    expect(findCommonPrefix(['guideRollerState.ts', 'GuideRollerPaper.tsx', 'guideRollerRows.ts', 'useCarryNote.ts'])).toBe('guideRoller');
  });

  it('前綴切在單字的邊界上，不切到一半', () => {
    expect(findCommonPrefix(['orderList.ts', 'orderLine.ts', 'orderLock.ts'])).toBe('order');
  });

  it('只有少數名字共用開頭、或開頭太短時不拿', () => {
    expect(findCommonPrefix(['guideRollerState.ts', 'guideRollerRows.ts', 'HomePage.tsx', 'NewPage.tsx', 'routes.tsx'])).toBe('');
    expect(findCommonPrefix(['aB.ts', 'aC.ts', 'aD.ts'])).toBe('');
  });

  it('拿掉前綴後剩太少就留整個名字，副檔名另外放', () => {
    expect(shortenMatrixName('guideRollerView.ts', 'guideRoller')).toEqual({ full: 'guideRollerView.ts', head: 'guideRoller', body: 'View', suffix: '.ts' });
    expect(shortenMatrixName('guideRoller.ts', 'guideRoller')).toEqual({ full: 'guideRoller.ts', head: '', body: 'guideRoller', suffix: '.ts' });
    expect(shortenMatrixName('Ims.Api', '')).toEqual({ full: 'Ims.Api', head: '', body: 'Ims.Api', suffix: '' });
  });

  it('拿掉的開頭留在 head，三段接起來就是原本的名字', () => {
    const name = shortenMatrixName('ReportCatalogService', 'Report');

    expect(name).toEqual({ full: 'ReportCatalogService', head: 'Report', body: 'CatalogService', suffix: '' });
    expect(`${name.head}${name.body}${name.suffix}`).toBe(name.full);
    expect(shortenMatrixName('report-catalog.ts', 'report').head).toBe('report-');
  });
});
