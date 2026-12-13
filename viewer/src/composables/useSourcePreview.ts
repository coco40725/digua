import { ref, watch, type Ref } from 'vue';

export interface SourceSnippet {
  path: string;
  startLine: number;
  endLine: number;
  totalLines: number;
  truncated: boolean;
  lines: string[];
}

interface RawSourceSnippet {
  path: string;
  start_line: number;
  end_line: number;
  total_lines: number;
  truncated: boolean;
  lines: string[];
}

interface SourceTarget {
  path: string;
  startLine?: number;
  endLine?: number;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const snippetCache = new Map<string, SourceSnippet>();

function formatCacheKey(target: SourceTarget, fullFile: boolean): string {
  if (fullFile || target.startLine === undefined) {
    return `${target.path}:full`;
  }

  return `${target.path}:${target.startLine}-${target.endLine ?? target.startLine}`;
}

function normalizeSnippet(raw: RawSourceSnippet): SourceSnippet {
  return {
    path: raw.path,
    startLine: raw.start_line,
    endLine: raw.end_line,
    totalLines: raw.total_lines,
    truncated: raw.truncated,
    lines: raw.lines,
  };
}

async function fetchSourceSnippet(target: SourceTarget, fullFile: boolean): Promise<SourceSnippet> {
  const key = formatCacheKey(target, fullFile);
  const cached = snippetCache.get(key);

  if (cached !== undefined) {
    return cached;
  }

  const body = fullFile || target.startLine === undefined
    ? { path: target.path }
    : { path: target.path, start_line: target.startLine, end_line: target.endLine ?? target.startLine };
  const response = await fetch('/api/source', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) });

  if (!response.ok) {
    throw new Error((await response.text()).trim() || `HTTP ${response.status}`);
  }

  const parsed = normalizeSnippet((await response.json()) as RawSourceSnippet);

  snippetCache.set(key, parsed);

  return parsed;
}

export function useSourcePreview(target: Ref<SourceTarget>, enabled: Ref<boolean>) {
  const snippet = ref<SourceSnippet>();
  const loading = ref(false);
  const error = ref<string>();
  const showFullFile = ref(false);
  let requestToken = 0;

  async function loadCurrentSource(): Promise<void> {
    if (!enabled.value || target.value.path === '') {
      snippet.value = undefined;
      error.value = undefined;

      return;
    }

    const token = ++requestToken;

    loading.value = true;
    error.value = undefined;

    try {
      const loaded = await fetchSourceSnippet(target.value, showFullFile.value);

      if (token === requestToken) snippet.value = loaded;
    } catch (caught) {
      if (token === requestToken) {
        snippet.value = undefined;
        error.value = caught instanceof Error ? caught.message : String(caught);
      }
    } finally {
      if (token === requestToken) loading.value = false;
    }
  }

  function toggleFullFile(): void {
    showFullFile.value = !showFullFile.value;
  }

  watch(() => [target.value.path, target.value.startLine, target.value.endLine] as const, () => {
    showFullFile.value = false;
    void loadCurrentSource();
  }, { immediate: true });
  watch([showFullFile, enabled], () => void loadCurrentSource());

  return { snippet, loading, error, showFullFile, toggleFullFile };
}
