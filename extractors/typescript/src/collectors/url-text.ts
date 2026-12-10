import { WILDCARD_SEGMENT } from './static-values.ts';

export interface ExternalUrl {
  host: string;
  url: string;
}

const ORIGIN_PATTERN = /^(https?):\/\/([^/?#]*)/i;
const LOCAL_HOST_NAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]']);

export function normalizeUrlPath(urlText: string): string | undefined {
  const withoutOrigin = urlText.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '');
  const withoutQuery = withoutOrigin.split(/[?#]/)[0] ?? '';
  const segments = withoutQuery
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => (segment.includes(WILDCARD_SEGMENT) ? WILDCARD_SEGMENT : segment));

  if (segments.every((segment) => segment === WILDCARD_SEGMENT) && segments.length > 0) {
    return undefined;
  }

  return `/${segments.join('/')}`;
}

export function findExternalUrl(urlText: string): ExternalUrl | undefined {
  const origin = ORIGIN_PATTERN.exec(urlText);
  const scheme = origin?.[1]?.toLowerCase();
  const hostWithPort = (origin?.[2] ?? '').replace(/^.*@/, '').toLowerCase();
  const host = hostWithPort.replace(/:\d+$/, '');

  if (scheme === undefined || host.length === 0 || host.includes(WILDCARD_SEGMENT) || LOCAL_HOST_NAMES.has(host)) {
    return undefined;
  }

  const path = normalizeUrlPath(urlText) ?? `/${WILDCARD_SEGMENT}`;

  return { host, url: `${scheme}://${hostWithPort}${path === '/' ? '' : path}` };
}
