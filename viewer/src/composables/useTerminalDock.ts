import { computed, getCurrentScope, inject, onScopeDispose, provide, ref, watch, type InjectionKey } from 'vue';
import type { useLayoutPrefs } from './useLayoutPrefs';
import { useTerminalSession } from './useTerminalSession';

type LayoutPrefs = ReturnType<typeof useLayoutPrefs>;

export type TerminalDock = ReturnType<typeof createTerminalDock>;

const TERMINAL_DOCK: InjectionKey<TerminalDock> = Symbol('terminal-dock');

export function isTerminalShortcut(event: KeyboardEvent): boolean {
  return event.type === 'keydown' && event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'Backquote';
}

function createTerminalDock(enabled: boolean, layout: LayoutPrefs) {
  const session = useTerminalSession();
  const available = computed(() => enabled && session.state.value.status !== 'unavailable');
  const shown = computed(() => available.value && !layout.terminalCollapsed.value);
  const focusRequests = ref(0);

  function toggle(): void {
    if (!available.value) {
      return;
    }

    layout.terminalCollapsed.value = !layout.terminalCollapsed.value;
    focusRequests.value += shown.value ? 1 : 0;
  }

  function collapse(): void {
    layout.terminalCollapsed.value = true;
  }

  watch(shown, (visible) => {
    if (visible && session.state.value.status === 'idle') {
      session.open();
    }
  }, { immediate: true });

  return { session, available, shown, focusRequests, side: layout.terminalDock, width: layout.terminalWidth, height: layout.terminalHeight, toggle, collapse };
}

function addShortcut(dock: TerminalDock): void {
  const runShortcut = (event: KeyboardEvent) => {
    if (isTerminalShortcut(event)) {
      event.preventDefault();
      dock.toggle();
    }
  };

  window.addEventListener('keydown', runShortcut);

  if (getCurrentScope() !== undefined) {
    onScopeDispose(() => window.removeEventListener('keydown', runShortcut));
  }
}

export function useTerminalDock(enabled: boolean, layout: LayoutPrefs): TerminalDock {
  const dock = createTerminalDock(enabled, layout);

  provide(TERMINAL_DOCK, dock);

  if (enabled) {
    addShortcut(dock);
  }

  return dock;
}

export function useTerminalDockContext(): TerminalDock {
  const dock = inject(TERMINAL_DOCK);

  if (dock === undefined) {
    throw new Error('useTerminalDockContext needs useTerminalDock in an ancestor component');
  }

  return dock;
}
