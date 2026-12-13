import { translate } from '../i18n/translate';
import { formatGenericDisplayName } from './type-names';
import { VIEW_DATA_VERSION, type ViewData } from './view-data';

export const GZIP_BASE64 = 'gzip+base64';

function readVersion(parsed: unknown): number {
  const version = typeof parsed === 'object' && parsed !== null ? (parsed as { version?: unknown }).version : undefined;

  return typeof version === 'number' ? version : 0;
}

function normalizeGenericNames(report: ViewData): ViewData {
  report.cards?.forEach((card) => {
    card.title = formatGenericDisplayName(card.key, card.title);
  });

  report.architecture?.dependencies?.units.forEach((unit) => {
    if (unit.kind === 'class') unit.name = formatGenericDisplayName(unit.id, unit.name);
  });

  report.architecture?.map.projects.forEach((project) => {
    project.modules.forEach((module) => {
      module.classes.forEach((cls) => {
        cls.name = formatGenericDisplayName(cls.key, cls.name);
      });
    });
  });

  return report;
}

export function parseViewData(json: string): ViewData {
  const parsed: unknown = JSON.parse(json);
  const version = readVersion(parsed);

  if (version !== VIEW_DATA_VERSION) {
    throw new Error(translate('shell.main.reportOutdated', { found: version, expected: VIEW_DATA_VERSION }));
  }

  return normalizeGenericNames(parsed as ViewData);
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
