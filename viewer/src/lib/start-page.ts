export interface ServeSession {
  startPage: boolean;
  reportTitle: string | null;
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

export interface MergeRequest {
  number: number;
  title: string;
  head: string;
  base: string;
  author: string;
}

export type ForgeStatus = 'listed' | 'missing' | 'failed' | 'unsupported';

export interface ChangeListing {
  forge: 'github' | 'gitlab' | 'other';
  forgeTool: 'gh' | 'glab' | null;
  forgeStatus: ForgeStatus;
  forgeMessage: string | null;
  mergeRequests: MergeRequest[];
  branches: string[];
  defaultBase: string | null;
}

export type AnalysisState = 'idle' | 'running' | 'finished' | 'failed';

export interface AnalysisStatus {
  state: AnalysisState;
  title: string;
  stage: string | null;
  message: string | null;
  reused: boolean;
}

export interface AnalysisJob {
  repository: string;
  base: string;
  head: string;
  merge_request: number | null;
  title: string;
}

export interface StageStep {
  key: string;
  label: string;
  state: 'done' | 'current' | 'waiting';
}

const STAGES: readonly { key: string; label: string }[] = [
  { key: 'fetch', label: '抓 origin 上最新的 branch' },
  { key: 'resolve', label: '找出兩邊的 commit' },
  { key: 'extract_base', label: '讀 base 的程式' },
  { key: 'extract_head', label: '讀 head 的程式' },
  { key: 'compose', label: '整理報告' },
];

const REMOTE_PREFIX = 'origin/';

const asText = (value: unknown): string | null => (typeof value === 'string' ? value : null);

export function parseServeSession(text: string): ServeSession {
  const fields = JSON.parse(text) as { start_page?: boolean; report?: { title?: string } | null };

  return { startPage: fields.start_page === true, reportTitle: asText(fields.report?.title) };
}

export function selectServedView(session: ServeSession, pathname: string): ServedView {
  if (!session.startPage) {
    return 'viewer';
  }

  return pathname === START_PATH || session.reportTitle === null ? 'start' : 'viewer';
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
    message: asText(fields.message),
    reused: fields.reused === true,
  };
}

export function listStageSteps(stage: string | null): StageStep[] {
  const currentIndex = STAGES.findIndex((step) => step.key === stage);

  return STAGES.map((step, index) => {
    if (index < currentIndex) {
      return { ...step, state: 'done' };
    }

    return { ...step, state: index === currentIndex ? 'current' : 'waiting' };
  });
}

const describeRequestKind = (listing: ChangeListing) => (listing.forge === 'github' ? 'PR' : 'MR');

export const formatMergeRequestNumber = (listing: ChangeListing, number: number) => `${listing.forge === 'gitlab' ? '!' : '#'}${number}`;

export function describeForgeNotice(listing: ChangeListing): string {
  const kind = describeRequestKind(listing);
  const tool = listing.forgeTool ?? '';
  const host = listing.forge === 'github' ? 'GitHub' : 'GitLab';
  const count = listing.mergeRequests.length;
  const notices: Record<ForgeStatus, string> = {
    listed: count > 0 ? `${host} 上有 ${count} 個開著的 ${kind}。` : `${host} 上沒有開著的 ${kind}，可以自己挑 branch。`,
    missing: `這台電腦沒有裝 ${tool}，列不出 ${kind}，請自己挑 branch。`,
    failed: `${tool} 列不出 ${kind}，請自己挑 branch。`,
    unsupported: 'origin 不是 GitHub 或 GitLab，請自己挑 branch。',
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
  return { repository, base, head, merge_request: null, title: `${head} → ${base}` };
}

const stripRemote = (branch: string) => (branch.startsWith(REMOTE_PREFIX) ? branch.slice(REMOTE_PREFIX.length) : branch);

export function findDefaultHead(branches: readonly string[], base: string | null): string {
  const baseName = base === null ? null : stripRemote(base);

  return branches.find((branch) => stripRemote(branch) !== baseName) ?? '';
}
