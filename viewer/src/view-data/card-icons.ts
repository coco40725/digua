import { translate } from '../i18n/translate';
import type { CardKind } from './card-keys';
import type { Region } from './regions';

export type IconName =
  | 'file' | 'class' | 'interface' | 'page' | 'table' | 'external' | 'folder' | 'namespace' | 'project' | 'database'
  | 'method' | 'function' | 'component' | 'hook' | 'graphql' | 'field' | 'column' | 'db-set';

export const KIND_WORDS: Record<IconName, string> = {
  file: 'file', class: 'class', interface: 'interface', page: 'page', table: 'table', external: 'external', folder: 'folder', namespace: 'namespace',
  project: 'project', database: 'database', method: 'method', function: 'function', component: 'component', hook: 'hook', graphql: 'query', field: 'field', column: 'column', 'db-set': 'dbset',
};

export const ICON_LABELS: Record<IconName, string> = {
  file: translate('canvas.tag.file'),
  class: translate('canvas.tag.class'),
  interface: translate('canvas.tag.interface'),
  page: translate('canvas.tag.page'),
  table: translate('canvas.tag.table'),
  external: translate('canvas.tag.external'),
  'db-set': translate('canvas.tag.dbSet'),
  folder: translate('canvas.tag.folder'),
  namespace: translate('canvas.tag.namespace'),
  project: translate('canvas.tag.project'),
  database: translate('canvas.tag.database'),
  method: translate('canvas.icon.method'),
  function: translate('canvas.icon.function'),
  component: translate('canvas.icon.component'),
  hook: 'hook',
  graphql: translate('canvas.icon.graphql'),
  field: translate('canvas.icon.field'),
  column: translate('canvas.icon.column'),
};

export interface MemberTraits {
  name: string;
  region: Region;
  nodeKind?: string;
  signature?: string;
}

const GRAPHQL_DOCUMENT = /^(query|mutation|subscription|fragment)\b/;

export function classifyMember(traits: MemberTraits): IconName {
  if (traits.nodeKind === 'operation' || GRAPHQL_DOCUMENT.test(traits.signature ?? '')) {
    return 'graphql';
  }

  if (traits.nodeKind === 'resolver' || traits.signature?.startsWith('Field ')) {
    return 'field';
  }

  if (/^use[A-Z]/.test(traits.name)) {
    return 'hook';
  }

  if (traits.nodeKind === 'component' || (traits.region === 'frontend' && traits.nodeKind === undefined && /^[A-Z][a-z]/.test(traits.name))) {
    return 'component';
  }

  return traits.nodeKind === 'method' || traits.region === 'backend' ? 'method' : 'function';
}

export type CardShape = CardKind | 'project' | 'module' | 'database';

const CARD_ICONS: Record<CardShape, IconName> = {
  page: 'page', class: 'class', interface: 'interface', file: 'file', table: 'table', external: 'external', project: 'project', module: 'folder', database: 'database',
};

export function resolveCardIcon(kind: CardShape, region: Region): IconName {
  return kind === 'module' && region === 'backend' ? 'namespace' : CARD_ICONS[kind];
}

export function resolveRowIcon(kind: CardShape, region: Region, icon: IconName | undefined): IconName {
  const fallback: Partial<Record<CardShape, IconName>> = { database: 'table', table: 'column', module: region === 'frontend' ? 'file' : 'class' };

  return icon ?? fallback[kind] ?? 'method';
}
