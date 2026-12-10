import { translate } from '../i18n/translate';
import type { CardKind } from './card-keys';
import type { Region } from './regions';

export type IconName =
  | 'file' | 'class' | 'interface' | 'page' | 'table' | 'external' | 'folder' | 'namespace' | 'project' | 'database'
  | 'method' | 'function' | 'component' | 'hook' | 'graphql' | 'field' | 'column';

export const ICON_PATHS: Record<IconName, readonly string[]> = {
  file: ['M4 1.8h5.2l3.3 3.3v9.1H4z', 'M9 1.8v3.4h3.5'],
  class: ['M2.5 3.2h11v9.6h-11z', 'M2.5 6.4h11'],
  interface: ['M8 2.6a3 3 0 1 1 0 6 3 3 0 0 1 0-6z', 'M8 8.6v5'],
  page: ['M2 3h12v10H2z', 'M2 6h12'],
  table: ['M2 3h12v10H2z', 'M2 6.4h12', 'M2 9.7h12', 'M6.4 6.4V13'],
  external: ['M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2z', 'M2 8h12', 'M8 2c2.2 2 2.2 10 0 12M8 2c-2.2 2-2.2 10 0 12'],
  folder: ['M1.8 3.6h4.4l1.5 1.7h6.5v7.1H1.8z'],
  namespace: ['M6 2.5C4 2.5 4.5 5 4.5 6S3.6 8 3 8c.6 0 1.5.5 1.5 2S4 13.5 6 13.5', 'M10 2.5c2 0 1.5 2.5 1.5 3.5s.9 2 1.5 2c-.6 0-1.5.5-1.5 2s.5 3.5-1.5 3.5'],
  project: ['M8 2l6 3-6 3-6-3z', 'M2 8l6 3 6-3', 'M2 11l6 3 6-3'],
  database: ['M3 4c0-1.1 2.2-2 5-2s5 .9 5 2-2.2 2-5 2-5-.9-5-2z', 'M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4'],
  method: ['M8 1.8l5.4 3v6.4L8 14.2l-5.4-3V4.8z', 'M2.6 4.8 8 7.8l5.4-3', 'M8 7.8v6.4'],
  function: ['M11 2.6c-1.9-.4-2.8.5-3.1 2.3L6.6 12c-.3 1.6-1.2 2-2.6 1.6', 'M5.2 6.6h5'],
  component: ['M8 1.8 14.2 8 8 14.2 1.8 8z', 'M8 5.4 10.6 8 8 10.6 5.4 8z'],
  hook: ['M5 2.4V9a3 3 0 0 0 6 0V6.8', 'M9.3 8.5 11 6.8l1.7 1.7'],
  graphql: ['M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9z', 'M8 4l3.5 6.2h-7z'],
  field: ['M2.5 8h7.5', 'M7.5 5 10.5 8l-3 3', 'M13.3 3v10'],
  column: ['M5.2 2h5.6v12H5.2z', 'M5.2 5.4h5.6'],
};

export const KIND_WORDS: Record<IconName, string> = {
  file: 'file', class: 'class', interface: 'interface', page: 'page', table: 'table', external: 'external', folder: 'folder', namespace: 'namespace',
  project: 'project', database: 'database', method: 'method', function: 'function', component: 'component', hook: 'hook', graphql: 'query', field: 'field', column: 'column',
};

export const ICON_LABELS: Record<IconName, string> = {
  file: translate('canvas.tag.file'),
  class: translate('canvas.tag.class'),
  interface: translate('canvas.tag.interface'),
  page: translate('canvas.tag.page'),
  table: translate('canvas.tag.table'),
  external: translate('canvas.tag.external'),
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
