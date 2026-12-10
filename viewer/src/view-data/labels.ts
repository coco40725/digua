import { translate } from '../i18n/translate';
import type { ReviewChangeKind } from './review-changes';

export const CHANGE_LABELS: Record<ReviewChangeKind, string> = {
  added: translate('common.change.added'),
  removed: translate('common.change.removed'),
  body: translate('common.change.modified'),
  signature: translate('common.change.modified'),
};
