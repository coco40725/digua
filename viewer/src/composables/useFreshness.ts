import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';
import { computeFreshnessDelay, parseFreshness, type Freshness } from '../start/freshness';
import { parseAnalysisStatus, type AnalysisStatus } from '../start/start-page';

const FOCUS_GAP_MS = 10_000;
const OFFLINE_RETRY_MS = 60_000;
const ANALYSIS_POLL_MS = 1_000;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function readOkText(response: Response): Promise<string> {
  const text = await response.text();

  if (!response.ok) {
    throw new Error(text || `${response.status}`);
  }

  return text;
}

const readAnalysis = async () => parseAnalysisStatus(await readOkText(await fetch('/api/analysis', { cache: 'no-store' })));

function useFreshnessWatch(isRerunning: () => boolean) {
  const freshness = ref<Freshness>();
  let timer: number | undefined;
  let lastAsked = 0;

  function schedule(delay: number | undefined): void {
    window.clearTimeout(timer);

    if (delay !== undefined) {
      timer = window.setTimeout(() => void refreshFreshness(), delay);
    }
  }

  async function refreshFreshness(): Promise<void> {
    lastAsked = Date.now();

    try {
      const response = await fetch('/api/freshness', { method: 'POST', headers: JSON_HEADERS, body: '{}', cache: 'no-store' });

      freshness.value = response.ok ? parseFreshness(await response.text()) : undefined;
      schedule(freshness.value && computeFreshnessDelay(freshness.value));
    } catch {
      schedule(OFFLINE_RETRY_MS);
    }
  }

  function refreshOnFocus(): void {
    if (Date.now() - lastAsked >= FOCUS_GAP_MS && !isRerunning()) {
      void refreshFreshness();
    }
  }

  onMounted(() => {
    void refreshFreshness();
    window.addEventListener('focus', refreshOnFocus);
  });
  onBeforeUnmount(() => {
    window.clearTimeout(timer);
    window.removeEventListener('focus', refreshOnFocus);
  });

  return freshness;
}

function useReportRerun(freshness: Ref<Freshness | undefined>, rerun: Ref<AnalysisStatus | undefined>, reload: () => void) {
  const rerunError = ref('');
  const cancelError = ref('');
  let timer: number | undefined;

  function settle(status: AnalysisStatus): void {
    rerun.value = status;

    if (status.state === 'finished') {
      reload();
    } else if (status.state === 'failed') {
      rerunError.value = status.message ?? '';
    } else if (status.state === 'running') {
      timer = window.setTimeout(() => void readRerunProgress(), ANALYSIS_POLL_MS);
    }
  }

  async function readRerunProgress(): Promise<void> {
    await readAnalysis().then(settle, (error: unknown) => {
      rerunError.value = describeError(error);
      rerun.value = undefined;
    });
  }

  async function startRerun(): Promise<void> {
    const job = freshness.value?.rerun;

    if (!job) {
      return;
    }

    rerunError.value = '';
    cancelError.value = '';

    try {
      rerun.value = parseAnalysisStatus(await readOkText(await fetch('/api/analysis', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(job) })));
      void readRerunProgress();
    } catch (error) {
      rerunError.value = describeError(error);
    }
  }

  async function cancelRerun(): Promise<void> {
    cancelError.value = '';

    try {
      rerun.value = parseAnalysisStatus(await readOkText(await fetch('/api/analysis/cancel', { method: 'POST', headers: JSON_HEADERS, body: '{}' })));
    } catch (error) {
      cancelError.value = describeError(error);
    }
  }

  onMounted(() => void readAnalysis().then((status) => (status.state === 'running' ? settle(status) : undefined), () => undefined));
  onBeforeUnmount(() => window.clearTimeout(timer));

  return { rerunError, cancelError, startRerun, cancelRerun };
}

export function useFreshness(reload: () => void) {
  const rerun = ref<AnalysisStatus>();
  const freshness = useFreshnessWatch(() => rerun.value?.state === 'running');
  const { rerunError, cancelError, startRerun, cancelRerun } = useReportRerun(freshness, rerun, reload);

  return { freshness, rerun, rerunError, cancelError, startRerun, cancelRerun };
}
