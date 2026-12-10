import { translate, translatePlural } from '../i18n/translate';
import type { AnalysisJob } from './start-page';

export type RerunJob = AnalysisJob & { force: true };

export interface Freshness {
  state: 'fresh' | 'behind' | 'unknown';
  checking: boolean;
  branch: string | null;
  newCommits: number;
  checkedAt: string | null;
  error: string | null;
  retryInSeconds: number | null;
  enabled: boolean;
  intervalSeconds: number | null;
  outdated: boolean;
  rerun: RerunJob | null;
}

export interface FreshnessHint {
  tone: 'notice' | 'quiet';
  text: string;
  title: string;
}

const CHECKING_POLL_MS = 2_000;
const SLOWEST_POLL_MS = 60_000;
const FRESHNESS_STATES = new Set(['fresh', 'behind', 'unknown']);

const asText = (value: unknown) => (typeof value === 'string' ? value : null);

export function parseRerunJob(value: unknown): RerunJob | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const job = value as Partial<RerunJob>;

  return typeof job.repository === 'string' && typeof job.head === 'string' ? ({ ...job, force: true } as RerunJob) : null;
}

export function parseFreshness(text: string): Freshness {
  const fields = JSON.parse(text) as Record<string, unknown>;
  const state = FRESHNESS_STATES.has(String(fields.state)) ? (fields.state as Freshness['state']) : 'unknown';

  return {
    state,
    checking: fields.checking === true,
    branch: asText(fields.branch),
    newCommits: typeof fields.new_commits === 'number' ? fields.new_commits : 0,
    checkedAt: asText(fields.checked_at),
    error: asText(fields.error),
    retryInSeconds: typeof fields.retry_in_seconds === 'number' ? fields.retry_in_seconds : null,
    enabled: fields.enabled === true,
    intervalSeconds: typeof fields.interval_seconds === 'number' ? fields.interval_seconds : null,
    outdated: fields.outdated === true,
    rerun: parseRerunJob(fields.rerun),
  };
}

export function formatCheckedTime(checkedAt: string | null): string {
  const checked = checkedAt === null ? Number.NaN : Date.parse(checkedAt);

  if (Number.isNaN(checked)) {
    return '';
  }

  return new Date(checked).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function describeBehind(freshness: Freshness): FreshnessHint {
  const branch = freshness.branch ?? '';
  const text = freshness.newCommits > 0 ? translatePlural('freshness.behind', freshness.newCommits, { branch }) : translate('freshness.moved', { branch });

  return { tone: 'notice', text, title: translate('freshness.behindTitle') };
}

function describeFailureTitle(freshness: Freshness, error: string): string {
  const failure = translate('freshness.unknownTitle', { error });

  if (freshness.retryInSeconds === null) {
    return failure;
  }

  return `${failure}\n${translate('freshness.retryTitle', { time: formatCheckedTime(freshness.checkedAt), seconds: freshness.retryInSeconds })}`;
}

function describeOutdated(freshness: Freshness): FreshnessHint {
  const title = freshness.rerun === null ? translate('freshness.outdatedNoRerun') : translate('freshness.outdatedTitle');

  return { tone: 'notice', text: translate('freshness.outdated'), title };
}

export function describeFreshness(freshness: Freshness): FreshnessHint | undefined {
  if (freshness.outdated) {
    return describeOutdated(freshness);
  }

  if (freshness.state === 'behind') {
    return describeBehind(freshness);
  }

  if (freshness.state === 'unknown' && freshness.error !== null) {
    return { tone: 'quiet', text: translate('freshness.unknown'), title: describeFailureTitle(freshness, freshness.error) };
  }

  return undefined;
}

export function describeRerunTitle(freshness: Freshness): string {
  const time = formatCheckedTime(freshness.checkedAt);

  if (freshness.checking) {
    return `${translate('freshness.rerunTitle')}\n${translate('freshness.checking')}`;
  }

  return freshness.state === 'fresh' && time !== '' ? `${translate('freshness.rerunTitle')}\n${translate('freshness.freshTitle', { time })}` : translate('freshness.rerunTitle');
}

export function computeFreshnessDelay(freshness: Freshness): number | undefined {
  if (freshness.checking) {
    return CHECKING_POLL_MS;
  }

  if (!freshness.enabled || freshness.intervalSeconds === null) {
    return undefined;
  }

  const waitSeconds = freshness.retryInSeconds ?? freshness.intervalSeconds;

  return Math.min(SLOWEST_POLL_MS, Math.max(CHECKING_POLL_MS, waitSeconds * 1000));
}
