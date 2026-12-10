import type { PathHop } from './architecture';
import { readRawPath } from './raw/relations';
import type { ImpactPath } from './review-units';

export interface RouteParts {
  page?: PathHop;
  api: PathHop;
  backend: PathHop[];
  end?: PathHop;
}

function isEnd(hop: PathHop | undefined): boolean {
  return hop !== undefined && (hop.target.startsWith('table:') || hop.target.startsWith('external:'));
}

export function splitRoute(path: ImpactPath): RouteParts | undefined {
  const hops = readRawPath(path).hops ?? [];
  const requestIndex = hops.findIndex((hop) => hop.kind === 'requests');
  const apiIndex = Math.max(requestIndex, 0);
  const api = hops[apiIndex];
  const end = isEnd(hops.at(-1)) ? hops.at(-1) : undefined;

  if (api === undefined) {
    return undefined;
  }

  return { page: requestIndex > 0 ? hops[0] : undefined, api, backend: hops.slice(apiIndex + 1, end === undefined ? hops.length : -1), end };
}

export function listPathTargets(path: ImpactPath): string[] {
  return (readRawPath(path).hops ?? []).map((hop) => hop.target);
}
