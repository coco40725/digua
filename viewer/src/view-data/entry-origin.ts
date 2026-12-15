import { translate } from '../i18n/translate';
import type { SystemEntrypoint } from './raw/architecture';
import type { ViewData } from './view-data';

function describeEntry(entry: SystemEntrypoint): string {
  if (entry.kind === 'job') {
    const registration = entry.registration;

    return registration === undefined
      ? translate('details.neighbors.entryJob')
      : translate('details.neighbors.entryJobRegistered', { file: registration.path.split('/').at(-1) ?? registration.path, line: registration.line });
  }

  if (entry.kind === 'page') return translate('details.neighbors.entryPage', { label: entry.label });

  return entry.kind === 'main' ? translate('details.neighbors.entryMain') : translate('details.neighbors.entryRequest', { label: entry.label });
}

export function describeEntryOrigin(report: ViewData, classKey: string, member?: string): string | undefined {
  const entries = (report.architecture?.map.entrypoints ?? []).filter((entry) => entry.class === classKey && (member === undefined || entry.member === member));
  const [entry] = entries;

  if (entry === undefined) return undefined;

  return entries.length > 1 ? translate('details.neighbors.entryMany', { count: entries.length }) : describeEntry(entry);
}
