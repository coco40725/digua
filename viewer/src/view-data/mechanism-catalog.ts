import { translate } from '../i18n/translate';
import type { ChannelKind, ViewData } from './view-data';

interface MechanismChannelRow {
  seed: string;
  channel: string;
  count: number;
}

export interface MechanismKindGroup {
  kind: ChannelKind;
  label: string;
  channels: MechanismChannelRow[];
}

const KIND_LABELS: Record<ChannelKind, string> = {
  storage: translate('shell.mechanismCatalog.kindStorage'),
  connectivity: translate('shell.mechanismCatalog.kindConnectivity'),
  lifecycle: translate('shell.mechanismCatalog.kindLifecycle'),
  event: translate('shell.mechanismCatalog.kindEvent'),
  timer: translate('shell.mechanismCatalog.kindTimer'),
  background: translate('shell.mechanismCatalog.kindBackground'),
};
const KIND_ORDER: readonly ChannelKind[] = ['storage', 'connectivity', 'lifecycle', 'event', 'timer', 'background'];
const CHANNEL_SEED_PREFIX = 'channel:';
export const SYMBOL_SEED_PREFIX = 'symbol:';

function countChannels(report: ViewData, kind: ChannelKind): MechanismChannelRow[] {
  const countsByChannel = new Map<string, number>();

  for (const touch of report.channel_touches ?? []) {
    if (touch.kind === kind && touch.via === undefined) {
      countsByChannel.set(touch.channel, (countsByChannel.get(touch.channel) ?? 0) + 1);
    }
  }

  return [...countsByChannel]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([channel, count]) => ({ seed: `${CHANNEL_SEED_PREFIX}${channel}`, channel, count }));
}

export function buildMechanismCatalog(report: ViewData): MechanismKindGroup[] {
  return KIND_ORDER
    .map((kind) => ({ kind, label: KIND_LABELS[kind], channels: countChannels(report, kind) }))
    .filter((group) => group.channels.length > 0);
}

export function filterMechanismCatalog(groups: readonly MechanismKindGroup[], query: string): MechanismKindGroup[] {
  const needle = query.trim().toLowerCase();

  if (needle === '') {
    return [...groups];
  }

  return groups
    .map((group) => ({ ...group, channels: group.channels.filter((row) => row.channel.toLowerCase().includes(needle)) }))
    .filter((group) => group.channels.length > 0);
}

export function describeSeed(seed: string): string {
  const colon = seed.indexOf(':');

  return colon < 0 ? seed : seed.slice(colon + 1);
}
