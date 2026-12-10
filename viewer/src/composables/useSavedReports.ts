import { ref, watch, type Ref } from 'vue';
import { parseSavedReports, type SavedReport } from '../start/saved-reports';
import type { ProjectEntry } from '../start/start-page';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

async function sendReportRequest(path: string, body: unknown): Promise<string> {
  const response = await fetch(path, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(text || `${response.status}`);
  }

  return text;
}

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useSavedReports(project: Ref<ProjectEntry | undefined>, openReport: () => void) {
  const reports = ref<SavedReport[]>([]);
  const error = ref('');
  const opening = ref<string>();

  async function loadReports(selected: ProjectEntry | undefined): Promise<void> {
    reports.value = [];
    error.value = '';

    if (!selected) {
      return;
    }

    try {
      reports.value = parseSavedReports(await sendReportRequest('/api/reports', { path: selected.path }));
    } catch (failure) {
      error.value = describeError(failure);
    }
  }

  async function openSavedReport(label: string): Promise<void> {
    if (!project.value) {
      return;
    }

    error.value = '';
    opening.value = label;

    try {
      await sendReportRequest('/api/reports/open', { path: project.value.path, label });
      openReport();
    } catch (failure) {
      error.value = describeError(failure);
      opening.value = undefined;
    }
  }

  watch(project, (selected) => void loadReports(selected), { immediate: true });

  return { reports, error, opening, openSavedReport };
}
