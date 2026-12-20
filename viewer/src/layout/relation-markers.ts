import type { RelationEnd } from '../view-data/card-model';

export const RELATION_ENDS: readonly RelationEnd[] = ['one', 'zero-or-one', 'zero-or-many'];

export function formatRelationMarkerId(end: RelationEnd): string {
  return `digua-relation-${end}`;
}
