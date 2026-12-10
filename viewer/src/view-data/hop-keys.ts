import type { PathHop } from './architecture';

export function formatHopKey(hop: PathHop): string {
  return hop.member === undefined ? hop.target : `${hop.target}#${hop.member}`;
}
