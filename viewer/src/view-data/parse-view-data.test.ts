import { describe, expect, it } from 'vitest';
import { GZIP_BASE64, decodeReportText, parseViewData } from './parse-view-data';

const REPORT_JSON = '{"route":"/orders","name":"</script>訂單"}';
const GZIPPED_REPORT = 'H4sIAAAAAAAC/6tWKsovLUlVslLSzy9KSS0qVtJRykvMBQnY6BcnF2UWlNi9WNH0dNo6pVoAM8b/WiwAAAA=';

describe('decodeReportText', () => {
  it('gzip+base64 的資料解得回原本的 JSON', async () => {
    await expect(decodeReportText(GZIPPED_REPORT, GZIP_BASE64)).resolves.toBe(REPORT_JSON);
  });

  it('沒有標 encoding 的舊報告照原文讀', async () => {
    await expect(decodeReportText(REPORT_JSON, null)).resolves.toBe(REPORT_JSON);
  });

  it('不認得的 encoding 直接報錯', async () => {
    await expect(decodeReportText(GZIPPED_REPORT, 'brotli+base64')).rejects.toThrow('brotli+base64');
  });
});

describe('parseViewData', () => {
  it('版本對得上就照原樣讀進來', () => {
    expect(parseViewData('{"version":1,"base":"a"}').base).toBe('a');
  });

  it('泛型類別的顯示名稱自動補上型別參數，與非泛型區分', () => {
    const parsed = parseViewData(JSON.stringify({
      version: 1,
      cards: [{ key: 'cs:App.MinJsonResult`1', kind: 'class', title: 'MinJsonResult`1', region: 'backend' }],
      architecture: {
        map: { projects: [{ name: 'App', path: 'App', region: 'backend', modules: [{ name: 'App', classes: [{ key: 'cs:App.MinJsonResult`1', name: 'MinJsonResult', path: 'MinJsonResult.cs', kind: 'class', members: [] }] }] }], entrypoints: [] },
        dependencies: { units: [{ id: 'cs:App.MinJsonResult', name: 'MinJsonResult', kind: 'class', region: 'backend', class_count: 0 }, { id: 'cs:App.MinJsonResult`1', name: 'MinJsonResult', kind: 'class', region: 'backend', class_count: 0 }], externals: [], levels: [] },
      },
    }));

    expect(parsed.cards[0]?.title).toBe('MinJsonResult<T>');
    expect(parsed.architecture?.dependencies?.units.map((unit) => unit.name)).toEqual(['MinJsonResult', 'MinJsonResult<T>']);
    expect(parsed.architecture?.map.projects[0]?.modules[0]?.classes[0]?.name).toBe('MinJsonResult<T>');
  });

  it('舊格式沒有 version、或版本不同，就請使用者重新分析', () => {
    expect(() => parseViewData('{"base":"a","graph":{}}')).toThrow('digua analyze');
    expect(() => parseViewData('{"version":2}')).toThrow('digua analyze');
  });
});
