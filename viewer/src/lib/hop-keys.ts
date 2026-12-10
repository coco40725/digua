import type { PathHop } from '../view-data/architecture';

export function formatHopKey(hop: PathHop): string {
  return hop.member === undefined ? hop.target : `${hop.target}#${hop.member}`;
}
