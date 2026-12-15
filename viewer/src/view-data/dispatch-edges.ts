import { translate } from '../i18n/translate';
import type { SystemUse } from './architecture';

const DISPATCH_LABELS: Partial<Record<string, string>> = { implements: translate('canvas.dispatch.implements'), overrides: translate('canvas.dispatch.overrides'), runs: translate('canvas.dispatch.runs') };

export function describeDispatchEdge(kind: string): string | undefined {
  return DISPATCH_LABELS[kind];
}

export function describeRegistration(registration: NonNullable<SystemUse['registration']>): string {
  return translate('canvas.dispatch.registeredAt', { file: registration.path.split('/').at(-1) ?? registration.path, line: registration.line });
}

const RELATIONS: Partial<Record<string, { up: string; down: string }>> = {
  implements: { up: translate('canvas.dispatch.interface'), down: translate('canvas.dispatch.implements') },
  overrides: { up: translate('canvas.dispatch.baseClass'), down: translate('canvas.dispatch.overrides') },
  runs: { up: translate('canvas.dispatch.caller'), down: translate('canvas.dispatch.runs') },
};

export function describeDispatchRelation(kind: string | undefined, side: 'up' | 'down'): string | undefined {
  return kind === undefined ? undefined : RELATIONS[kind]?.[side];
}
