import { translate } from '../i18n/translate';
const DISPATCH_LABELS: Partial<Record<string, string>> = { implements: translate('canvas.dispatch.implements'), overrides: translate('canvas.dispatch.overrides') };

export const isDispatchKind = (kind: string) => DISPATCH_LABELS[kind] !== undefined;

export function describeDispatchEdge(kind: string): string | undefined {
  return DISPATCH_LABELS[kind];
}

const RELATIONS: Partial<Record<string, { up: string; down: string }>> = {
  implements: { up: translate('canvas.dispatch.interface'), down: translate('canvas.dispatch.implements') },
  overrides: { up: translate('canvas.dispatch.baseClass'), down: translate('canvas.dispatch.overrides') },
};

export function describeDispatchRelation(kind: string | undefined, side: 'up' | 'down'): string | undefined {
  return kind === undefined ? undefined : RELATIONS[kind]?.[side];
}
