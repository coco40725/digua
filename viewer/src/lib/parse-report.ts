import type { ImpactReport } from './report-model';

export const GZIP_BASE64 = 'gzip+base64';

export function parseReport(json: string): ImpactReport {
  return JSON.parse(json) as ImpactReport;
}

function decodeBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.trim());
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

export async function decodeReportText(text: string, encoding: string | null): Promise<string> {
  if (encoding === null) {
    return text;
  }

  if (encoding !== GZIP_BASE64) {
    throw new Error(`unknown report data encoding: ${encoding}`);
  }

  const compressed = new Response(decodeBase64(text)).body;

  if (compressed === null) {
    throw new Error('report data is empty');
  }

  return new Response(compressed.pipeThrough(new DecompressionStream('gzip'))).text();
}
