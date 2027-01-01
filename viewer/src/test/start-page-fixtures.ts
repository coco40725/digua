import { mount } from '@vue/test-utils';
import { vi } from 'vitest';
import { defineComponent } from 'vue';
import { useStartPage } from '../composables/useStartPage';
import type { ProjectEntry } from '../start/start-page';

export const SHOP: ProjectEntry = { path: '/work/shop', name: 'shop' };
export const BILLING: ProjectEntry = { path: '/work/billing', name: 'billing' };

const LISTING = JSON.stringify({ forge: 'other', forge_tool: null, forge_status: 'unsupported', forge_message: null, merge_requests: [], branches: ['main', 'login'], default_base: 'main' });
const mounted: { unmount: () => void }[] = [];

export function stubStartServer(analyses: readonly string[], projects: readonly ProjectEntry[] = [SHOP, BILLING]): string[] {
  const requests: string[] = [];
  const queue = [...analyses];
  const readAnalysis = () => (queue.length > 1 ? queue.shift() : queue[0]) ?? '';

  vi.stubGlobal('fetch', (path: string, init: RequestInit = {}) => {
    const answers: Readonly<Record<string, () => string>> = {
      '/api/projects': () => JSON.stringify({ projects, extractors: { csharp: null, typescript: null } }),
      '/api/changes': () => LISTING,
      '/api/analysis': readAnalysis,
    };
    const answer = answers[path];

    requests.push(`${init.method ?? 'GET'} ${path}`);

    return Promise.resolve(new Response(answer?.() ?? 'not found', { status: answer === undefined ? 404 : 200 }));
  });

  return requests;
}

export function mountStartPage(openReport: () => void = () => undefined): ReturnType<typeof useStartPage> {
  let page: ReturnType<typeof useStartPage> | undefined;
  const Host = defineComponent({
    setup() {
      page = useStartPage(openReport);

      return () => null;
    },
  });

  mounted.push(mount(Host));

  return page as ReturnType<typeof useStartPage>;
}

export function closeStartPages(): void {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
}
