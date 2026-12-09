import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';
import {
  parseAnalysisStatus,
  parseChangeListing,
  type AnalysisJob,
  type AnalysisStatus,
  type ChangeListing,
  type ExtractorPaths,
  type ProjectEntry,
} from '../lib/start-page';

const ANALYSIS_POLL_MS = 1000;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export interface StartPageState {
  projects: Ref<ProjectEntry[]>;
  extractors: Ref<ExtractorPaths | undefined>;
  project: Ref<ProjectEntry | undefined>;
  projectError: Ref<string>;
  listing: Ref<ChangeListing | undefined>;
  listingError: Ref<string>;
  listingBusy: Ref<boolean>;
  analysis: Ref<AnalysisStatus | undefined>;
  analysisError: Ref<string>;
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

function createState(): StartPageState {
  return {
    projects: ref([]),
    extractors: ref(),
    project: ref(),
    projectError: ref(''),
    listing: ref(),
    listingError: ref(''),
    listingBusy: ref(false),
    analysis: ref(),
    analysisError: ref(''),
  };
}

async function loadProjects(state: StartPageState): Promise<void> {
  const text = await readText(await fetch('/api/projects', { cache: 'no-store' }));
  const fields = JSON.parse(text) as { projects: ProjectEntry[]; extractors: ExtractorPaths };

  state.projects.value = fields.projects;
  state.extractors.value = fields.extractors;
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

async function addProject(state: StartPageState, path: string): Promise<void> {
  state.projectError.value = '';

  try {
    const project = JSON.parse(await readText(await sendJson('/api/projects', { path }))) as ProjectEntry;

    await loadProjects(state);
    await loadListing(state, project);
  } catch (error) {
    state.projectError.value = describeError(error);
  }
}

async function loadAnalysis(state: StartPageState): Promise<AnalysisStatus> {
  const status = parseAnalysisStatus(await readText(await fetch('/api/analysis', { cache: 'no-store' })));

  state.analysis.value = status;

  return status;
}

export function useStartPage(openReport: () => void) {
  const state = createState();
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
    state.analysisError.value = '';

    try {
      state.analysis.value = parseAnalysisStatus(await readText(await sendJson('/api/analysis', job)));
      void readAnalysisProgress();
    } catch (error) {
      state.analysisError.value = describeError(error);
    }
  }

  onMounted(() => {
    void loadProjects(state).catch((error: unknown) => (state.projectError.value = describeError(error)));
    void loadAnalysis(state).then((status) => (status.state === 'running' ? readAnalysisProgress() : undefined), () => undefined);
  });
  onBeforeUnmount(() => window.clearTimeout(pollTimer));

  return {
    state,
    selectProject: (project: ProjectEntry) => loadListing(state, project),
    addProject: (path: string) => addProject(state, path),
    startAnalysis,
  };
}
