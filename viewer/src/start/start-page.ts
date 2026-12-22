import { translate, translatePlural } from '../i18n/translate';

export interface ServeSession {
  startPage: boolean;
  reportTitle: string | null;
  projectName: string | null;
  baseBranch: string | null;
  headBranch: string | null;
}

export type ServedView = 'start' | 'viewer';

export const START_PATH = '/start';

export interface ProjectEntry {
  path: string;
  name: string;
}

export interface ExtractorPaths {
  csharp: string | null;
  typescript: string | null;
}

export interface RuntimePaths {
  dotnet: string | null;
  node: string | null;
}

export interface MergeRequest {
  number: number;
  title: string;
  head: string;
  base: string;
  author: string;
}

type ForgeStatus = 'listed' | 'missing' | 'failed' | 'unsupported';

export interface ChangeListing {
  forge: 'github' | 'gitlab' | 'other';
  forgeTool: 'gh' | 'glab' | null;
  forgeStatus: ForgeStatus;
  forgeMessage: string | null;
  mergeRequests: MergeRequest[];
  branches: string[];
  defaultBase: string | null;
}

type AnalysisState = 'idle' | 'running' | 'finished' | 'failed' | 'canceled';

export interface AnalysisStatus {
  state: AnalysisState;
  title: string;
  stage: string | null;
  steps: string[];
  step: string | null;
  message: string | null;
  reused: boolean;
  architectureOnly: boolean;
  canceling: boolean;
}

export type StartView = 'review' | 'architecture';

export interface AnalysisJob {
  repository: string;
  base: string;
  head: string;
  merge_request: number | null;
  title: string;
  remote_ref?: string;
  architecture_only?: boolean;
}

export interface MergeRequestLookup {
  repository: string;
  name: string;
  number: number;
  title: string;
  base: string | null;
  baseNote: string | null;
  remoteRef: string;
  head: string;
}

export interface UntrustedRepository {
  path: string;
  message: string;
}

export interface StageStep {
  key: string;
  label: string;
  state: 'done' | 'current' | 'waiting';
}

const STAGES: readonly { key: string; label: string }[] = [
  { key: 'fetch', label: translate('start.stage.fetch') },
  { key: 'resolve', label: translate('start.stage.resolve') },
  { key: 'extract_base', label: translate('start.stage.extractBase') },
  { key: 'extract_head', label: translate('start.stage.extractHead') },
  { key: 'compose', label: translate('start.stage.compose') },
];

const REMOTE_PREFIX = 'origin/';

export const stripRemote = (branch: string) => (branch.startsWith(REMOTE_PREFIX) ? branch.slice(REMOTE_PREFIX.length) : branch);

const asText = (value: unknown): string | null => (typeof value === 'string' ? value : null);

export function parseServeSession(text: string): ServeSession {
  const fields = JSON.parse(text) as { start_page?: boolean; report?: { title?: string; project?: string; base?: string; head?: string } | null };
  const base = asText(fields.report?.base);
  const head = asText(fields.report?.head);

  return {
    startPage: fields.start_page === true,
    reportTitle: asText(fields.report?.title),
    projectName: asText(fields.report?.project),
    baseBranch: base === null ? null : stripRemote(base),
    headBranch: head === null ? null : stripRemote(head),
  };
}

export function isStartPath(pathname: string): boolean {
  return (pathname.replace(/\/+$/, '') || '/') === START_PATH;
}

export function selectServedView(session: ServeSession, pathname: string): ServedView {
  if (!session.startPage) {
    return 'viewer';
  }

  return isStartPath(pathname) || session.reportTitle === null ? 'start' : 'viewer';
}

export function parseChangeListing(text: string): ChangeListing {
  const fields = JSON.parse(text) as Record<string, unknown>;

  return {
    forge: fields.forge as ChangeListing['forge'],
    forgeTool: fields.forge_tool as ChangeListing['forgeTool'],
    forgeStatus: fields.forge_status as ForgeStatus,
    forgeMessage: asText(fields.forge_message),
    mergeRequests: fields.merge_requests as MergeRequest[],
    branches: fields.branches as string[],
    defaultBase: asText(fields.default_base),
  };
}

export function parseAnalysisStatus(text: string): AnalysisStatus {
  const fields = JSON.parse(text) as Record<string, unknown>;

  return {
    state: fields.state as AnalysisState,
    title: asText(fields.title) ?? '',
    stage: asText(fields.stage),
    steps: Array.isArray(fields.steps) ? fields.steps.filter((step): step is string => typeof step === 'string') : [],
    step: asText(fields.step),
    message: asText(fields.message),
    reused: fields.reused === true,
    architectureOnly: fields.architecture_only === true,
    canceling: fields.canceling === true,
  };
}

const ARCHITECTURE_STAGES: readonly { key: string; label: string }[] = [
  { key: 'fetch', label: translate('start.stage.fetch') },
  { key: 'resolve', label: translate('start.stage.resolveBranch') },
  { key: 'extract_head', label: translate('start.stage.extractBranch') },
  { key: 'compose', label: translate('start.stage.compose') },
];

const EXTRACT_STEP_LABELS: Readonly<Record<string, string>> = {
  export: translate('start.extractStep.export'),
  csharp: translate('start.extractStep.csharp'),
  typescript: translate('start.extractStep.typescript'),
};

function markSteps(entries: readonly { key: string; label: string }[], currentKey: string | null): StageStep[] {
  const currentIndex = entries.findIndex((step) => step.key === currentKey);

  return entries.map((step, index) => {
    if (index < currentIndex) {
      return { ...step, state: 'done' };
    }

    return { ...step, state: index === currentIndex ? 'current' : 'waiting' };
  });
}

export function listStageSteps(stage: string | null, architectureOnly = false): StageStep[] {
  return markSteps(architectureOnly ? ARCHITECTURE_STAGES : STAGES, stage);
}

export function listExtractSteps(steps: readonly string[], currentStep: string | null): StageStep[] {
  const entries = steps.map((key) => ({ key, label: EXTRACT_STEP_LABELS[key] ?? key }));

  return markSteps(entries, currentStep);
}

export const describeRequestKind = (listing: ChangeListing) => (listing.forge === 'github' ? 'PR' : 'MR');

export const formatMergeRequestNumber = (listing: ChangeListing, number: number) => `${listing.forge === 'gitlab' ? '!' : '#'}${number}`;

export function describeForgeNotice(listing: ChangeListing): string {
  const kind = describeRequestKind(listing);
  const tool = listing.forgeTool ?? '';
  const host = listing.forge === 'github' ? 'GitHub' : 'GitLab';
  const count = listing.mergeRequests.length;
  const notices: Record<ForgeStatus, string> = {
    listed: count > 0 ? translatePlural('start.forgeNotice.listed', count, { host, kind }) : translate('start.forgeNotice.listedNone', { host, kind }),
    missing: translate('start.forgeNotice.missing', { tool, kind }),
    failed: translate('start.forgeNotice.failed', { tool, kind }),
    unsupported: translate('start.forgeNotice.unsupported'),
  };

  return notices[listing.forgeStatus];
}

export function buildMergeRequestJob(repository: string, listing: ChangeListing, mergeRequest: MergeRequest): AnalysisJob {
  return {
    repository,
    base: `${REMOTE_PREFIX}${mergeRequest.base}`,
    head: `${REMOTE_PREFIX}${mergeRequest.head}`,
    merge_request: mergeRequest.number,
    title: `${formatMergeRequestNumber(listing, mergeRequest.number)} ${mergeRequest.title}`,
  };
}

export function buildBranchJob(repository: string, head: string, base: string): AnalysisJob {
  return { repository, base, head, merge_request: null, title: `${base} → ${head}` };
}


export function findDefaultHead(branches: readonly string[], base: string | null): string {
  const baseName = base === null ? null : stripRemote(base);

  return branches.find((branch) => stripRemote(branch) !== baseName) ?? '';
}

export function parseUntrustedRepository(text: string): UntrustedRepository | null {
  const fields = JSON.parse(text) as { untrusted_repository?: unknown; message?: unknown };
  const path = asText(fields.untrusted_repository);

  return path === null ? null : { path, message: asText(fields.message) ?? '' };
}

export function parseMergeRequestLookup(text: string): MergeRequestLookup {
  const fields = JSON.parse(text) as Record<string, unknown>;

  return {
    repository: String(fields.repository),
    name: String(fields.name),
    number: Number(fields.number),
    title: String(fields.title),
    base: asText(fields.base),
    baseNote: asText(fields.base_note),
    remoteRef: String(fields.remote_ref),
    head: String(fields.head),
  };
}

export function buildLinkJob(lookup: MergeRequestLookup, base: string): AnalysisJob {
  return {
    repository: lookup.repository,
    base,
    head: lookup.head,
    merge_request: lookup.number,
    title: lookup.title,
    remote_ref: lookup.remoteRef,
  };
}

export function buildArchitectureJob(repository: string, branch: string): AnalysisJob {
  return { repository, base: branch, head: branch, merge_request: null, title: translate('start.architectureJobTitle', { branch }), architecture_only: true };
}
