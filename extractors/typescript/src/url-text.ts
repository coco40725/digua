import { WILDCARD_SEGMENT } from './static-values.ts';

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
