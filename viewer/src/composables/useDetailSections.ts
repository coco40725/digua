import { computed, ref, type Ref } from 'vue';

const STORAGE_KEY = 'digua.details.sections.v1';

let shared: Ref<Record<string, boolean>> | undefined;

function readCollapsed(): Record<string, boolean> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');

    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveCollapsed(collapsed: Record<string, boolean>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(collapsed));
  } catch {
    return;
  }
}

export function useDetailSections() {
  shared ??= ref(readCollapsed());
  const collapsed = shared;

  function isCollapsed(id: string, fallback = false): boolean {
    return collapsed.value[id] ?? fallback;
  }

  function toggleSection(id: string, fallback = false): void {
    collapsed.value = { ...collapsed.value, [id]: !isCollapsed(id, fallback) };
    saveCollapsed(collapsed.value);
  }

  const wrapCode = computed(() => !isCollapsed('code.wrap-off'));

  function toggleWrap(): void {
    toggleSection('code.wrap-off');
  }

  return { isCollapsed, toggleSection, wrapCode, toggleWrap };
}
