import { describe, expect, it } from 'vitest';
import { GZIP_BASE64, decodeReportText, parseViewData } from './parse-view-data';

const REPORT_JSON = '{"route":"/orders","name":"</script>訂單"}';
const GZIPPED_REPORT = 'H4sIAAAAAAAC/6tWKsovLUlVslLSzy9KSS0qVtJRykvMBQnY6BcnF2UWlNi9WNH0dNo6pVoAM8b/WiwAAAA=';

describe('不是規則：格式契約', () => {
  it('gzip+base64 的資料解得回原本的 JSON', async () => {
    await expect(decodeReportText(GZIPPED_REPORT, GZIP_BASE64)).resolves.toBe(REPORT_JSON);
  });

  it('沒有標 encoding 的舊報告照原文讀', async () => {
    await expect(decodeReportText(REPORT_JSON, null)).resolves.toBe(REPORT_JSON);
  });

  it('不認得的 encoding 直接報錯', async () => {
    await expect(decodeReportText(GZIPPED_REPORT, 'brotli+base64')).rejects.toThrow('brotli+base64');
  });

  it('版本對得上就照原樣讀進來', () => {
    expect(parseViewData('{"version":1,"base":"a"}').base).toBe('a');
  });
});
