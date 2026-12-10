import { describe, expect, it } from 'vitest';
import { findCommonPrefix, placeMatrixNames, shortenMatrixName } from './matrix-names';
import { countWrappedLines } from './card-width';

const FIT = { font: 12, padding: 40, minWidth: 100, maxWidth: 220 };

describe('矩陣列名', () => {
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
    expect(shortenMatrixName('guideRollerView.ts', 'guideRoller')).toEqual({ full: 'guideRollerView.ts', body: 'View', suffix: '.ts' });
    expect(shortenMatrixName('guideRoller.ts', 'guideRoller')).toEqual({ full: 'guideRoller.ts', body: 'guideRoller', suffix: '.ts' });
    expect(shortenMatrixName('Ims.Api', '')).toEqual({ full: 'Ims.Api', body: 'Ims.Api', suffix: '' });
  });

  it('列名欄照最長的名字放寬，超過上限就折成兩行', () => {
    const short = placeMatrixNames([{ id: 'a', name: 'api' }], FIT);
    const long = placeMatrixNames([{ id: 'a', name: 'GuideRollerReplacementsSectionWithAVeryLongName.tsx' }], FIT);

    expect([short.width, short.lines]).toEqual([100, 1]);
    expect([long.width, long.lines]).toEqual([236, 2]);
  });

  it('兩行放不下的名字，列名欄放寬到兩行放得下，不把字切掉', () => {
    const name = 'FormInstanceAggregateRevisionHistorySnapshotProjectionReaderWriter.ts';
    const names = placeMatrixNames([{ id: 'a', name }], FIT);

    expect(names.width).toBeGreaterThan(FIT.maxWidth);
    expect(names.lines).toBe(2);
    expect(countWrappedLines(name, names.width - FIT.padding, FIT.font, 'ui')).toBeLessThanOrEqual(2);
  });

  it('只拿前面幾個名字算前綴，後面的名字照原樣', () => {
    const names = placeMatrixNames([{ id: 'a', name: 'guideRollerAlpha.ts' }, { id: 'b', name: 'guideRollerBeta.ts' }, { id: 'c', name: 'guideRollerGamma.ts' }, { id: 'x', name: 'guideRollerOutside' }], FIT, 3);

    expect(names.namesById.get('a')?.body).toBe('Alpha');
    expect(names.namesById.get('x')?.body).toBe('guideRollerOutside');
  });
});
