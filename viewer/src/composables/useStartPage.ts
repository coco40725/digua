import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import {
  parseAnalysisStatus,
  parseChangeListing,
  parseMergeRequestLookup,
  parseUntrustedRepository,
  type AnalysisJob,
  type AnalysisStatus,
  type ChangeListing,
  type ExtractorPaths,
  type MergeRequestLookup,
  type RuntimePaths,
  type StartView,
  type ProjectEntry,
  type UntrustedRepository,
} from '../start/start-page';

const ANALYSIS_POLL_MS = 1000;
const UNTRUSTED_STATUS = 409;
const VIEW_STORAGE_KEY = 'digua.start-view';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export interface StartPageState {
  view: Ref<StartView>;
  projects: Ref<ProjectEntry[]>;
  extractors: Ref<ExtractorPaths | undefined>;
  runtimes: Ref<RuntimePaths | undefined>;
  project: Ref<ProjectEntry | undefined>;
  projectError: Ref<string>;
  untrusted: Ref<UntrustedRepository | undefined>;
  trustError: Ref<string>;
  trustBusy: Ref<boolean>;
  listing: Ref<ChangeListing | undefined>;
  listingError: Ref<string>;
  listingBusy: Ref<boolean>;
  linkTarget: Ref<MergeRequestLookup | undefined>;
  linkError: Ref<string>;
  linkBusy: Ref<boolean>;
  analysis: Ref<AnalysisStatus | undefined>;
  analysisStarting: Ref<boolean>;
  analysisError: Ref<string>;
  cancelError: Ref<string>;
}

async function readText(response: Response): Promise<string> {
  const text = await response.text();

  if (!response.ok) {
    throw new Error(text || `${response.status}`);
  }

  return text;
}

const sendJson = (path: string, body: unknown) => fetch(path, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) });

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error));

function loadView(): StartView {
  return 'architecture';
}

function createState(): StartPageState {
  return {
    view: ref(loadView()),
    projects: ref([]),
    extractors: ref(),
    runtimes: ref(),
    project: ref(),
    projectError: ref(''),
    untrusted: ref(),
    trustError: ref(''),
    trustBusy: ref(false),
    listing: ref(),
    listingError: ref(''),
    listingBusy: ref(false),
    linkTarget: ref(),
    linkError: ref(''),
    linkBusy: ref(false),
    analysis: ref(),
    analysisStarting: ref(false),
    analysisError: ref(''),
    cancelError: ref(''),
  };
}

const isAnalyzing = (state: StartPageState): boolean => state.analysisStarting.value || state.analysis.value?.state === 'running';

async function loadProjects(state: StartPageState): Promise<void> {
  const text = await readText(await fetch('/api/projects', { cache: 'no-store' }));
  const fields = JSON.parse(text) as { projects: ProjectEntry[]; extractors: ExtractorPaths; runtimes?: RuntimePaths };

  state.projects.value = fields.projects;
  state.extractors.value = fields.extractors;
  state.runtimes.value = fields.runtimes;
}

async function loadListing(state: StartPageState, project: ProjectEntry): Promise<void> {
  state.project.value = project;
  state.listing.value = undefined;
  state.listingError.value = '';
  state.listingBusy.value = true;

  try {
    state.listing.value = parseChangeListing(await readText(await sendJson('/api/changes', { path: project.path })));
  } catch (error) {
    state.listingError.value = describeError(error);
  } finally {
    state.listingBusy.value = false;
  }
}

function selectProject(state: StartPageState, project: ProjectEntry): Promise<void> {
  if (isAnalyzing(state) && state.project.value !== undefined) {
    return Promise.resolve();
  }

  if (state.linkTarget.value?.repository !== project.path) {
    state.linkTarget.value = undefined;
  }

  return loadListing(state, project);
}

function selectLatestProject(state: StartPageState): Promise<void> | undefined {
  const latest = state.projects.value[0];

  return state.project.value === undefined && latest !== undefined ? selectProject(state, latest) : undefined;
}

async function loadLinkTarget(state: StartPageState, link: string): Promise<void> {
  if (isAnalyzing(state)) {
    return;
  }

  state.linkError.value = '';
  state.linkBusy.value = true;

  try {
    const lookup = parseMergeRequestLookup(await readText(await sendJson('/api/merge-request-link', { link })));

    state.linkTarget.value = lookup;
    await loadListing(state, { path: lookup.repository, name: lookup.name });
  } catch (error) {
    state.linkError.value = describeError(error);
  } finally {
    state.linkBusy.value = false;
  }
}

async function openAddedProject(state: StartPageState, response: Response): Promise<void> {
  const project = JSON.parse(await readText(response)) as ProjectEntry;

  await loadProjects(state);
  await selectProject(state, project);
}

async function addProject(state: StartPageState, path: string): Promise<void> {
  if (isAnalyzing(state)) {
    return;
  }

  state.projectError.value = '';

  try {
    const response = await sendJson('/api/projects', { path });

    if (response.status === UNTRUSTED_STATUS) {
      state.untrusted.value = parseUntrustedRepository(await response.text()) ?? undefined;
      state.trustError.value = '';
      return;
    }

    await openAddedProject(state, response);
  } catch (error) {
    state.projectError.value = describeError(error);
  }
}

async function trustRepository(state: StartPageState): Promise<void> {
  const untrusted = state.untrusted.value;

  if (!untrusted) {
    return;
  }

  state.trustError.value = '';
  state.trustBusy.value = true;

  try {
    await openAddedProject(state, await sendJson('/api/trusted-repositories', { path: untrusted.path }));
    state.untrusted.value = undefined;
  } catch (error) {
    state.trustError.value = describeError(error);
  } finally {
    state.trustBusy.value = false;
  }
}

async function loadAnalysis(state: StartPageState): Promise<AnalysisStatus> {
  const status = parseAnalysisStatus(await readText(await fetch('/api/analysis', { cache: 'no-store' })));

  state.analysis.value = status;

  return status;
}

async function cancelAnalysis(state: StartPageState): Promise<void> {
  state.cancelError.value = '';

  try {
    state.analysis.value = parseAnalysisStatus(await readText(await sendJson('/api/analysis/cancel', {})));
  } catch (error) {
    state.cancelError.value = describeError(error);
  }
}

export function useStartPage(openReport: () => void) {
  const state = createState();

  watch(state.view, (view) => localStorage.setItem(VIEW_STORAGE_KEY, view));

  let pollTimer: number | undefined;

  async function readAnalysisProgress(): Promise<void> {
    window.clearTimeout(pollTimer);

    const status = await loadAnalysis(state).catch((error: unknown) => {
      state.analysisError.value = describeError(error);
    });

    if (status?.state === 'finished') {
      openReport();
    } else if (status?.state === 'running') {
      pollTimer = window.setTimeout(() => void readAnalysisProgress(), ANALYSIS_POLL_MS);
    }
  }

  async function startAnalysis(job: AnalysisJob): Promise<void> {
    if (isAnalyzing(state)) {
      return;
    }

    state.analysisError.value = '';
    state.cancelError.value = '';
    state.analysisStarting.value = true;

    try {
      state.analysis.value = parseAnalysisStatus(await readText(await sendJson('/api/analysis', job)));
      void readAnalysisProgress();
    } catch (error) {
      state.analysisError.value = describeError(error);
    } finally {
      state.analysisStarting.value = false;
    }
  }

  onMounted(() => {
    void loadProjects(state)
      .then(() => selectLatestProject(state))
      .catch((error: unknown) => (state.projectError.value = describeError(error)));
    void loadAnalysis(state).then((status) => (status.state === 'running' ? readAnalysisProgress() : undefined), () => undefined);
  });
  onBeforeUnmount(() => window.clearTimeout(pollTimer));

  return {
    state,
    selectProject: (project: ProjectEntry) => selectProject(state, project),
    loadLinkTarget: (link: string) => loadLinkTarget(state, link),
    addProject: (path: string) => addProject(state, path),
    trustRepository: () => trustRepository(state),
    dismissTrust: () => (state.untrusted.value = undefined),
    startAnalysis,
    cancelAnalysis: () => cancelAnalysis(state),
  };
}
