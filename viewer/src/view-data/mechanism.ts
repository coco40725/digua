import type { ChannelKind } from './view-data';

export interface MechanismTouch {
  symbol: string;
  name: string;
  location?: string;
  'op': string;
  api: string;
  channel: string;
  key_source: string;
  key_function?: string;
  via?: string;
}

export interface MechanismStore {
  'op': string;
  channel: string;
}

export interface MechanismStep {
  symbol: string;
  name: string;
  location?: string;
  stores?: MechanismStore[];
  requests?: string[];
  next?: MechanismStep[];
}

export interface MechanismChannel {
  kind: ChannelKind;
  channel: string;
  touches: MechanismTouch[];
}

export type MechanismBreakReason = 'library-listener' | 'dynamic-key' | 'unresolved-parameter';

export interface Mechanism {
  channels: MechanismChannel[];
  triggers: { touch: MechanismTouch; flows: MechanismStep[] }[];
  writers: { touch: MechanismTouch; callers: MechanismStep }[];
  starts: { callers: MechanismStep; callees: MechanismStep }[];
  breaks: { touch: MechanismTouch; reason: MechanismBreakReason }[];
}

export function readOperation(entry: { 'op': string }): string {
  return entry['op'];
}
