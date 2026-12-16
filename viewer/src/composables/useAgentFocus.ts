import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { buildAgentFocusPlan } from '../filter/agent-focus-plan';
import { parseAgentFocus, type AgentFocus } from '../view-data/agent-focus';
import type { ViewData } from '../view-data/view-data';

const FOCUS_POLL_MS = 2000;

export function useAgentFocus(report: ViewData, served: boolean) {
  const agentFocus = ref<AgentFocus>();
  const agentFocusOnline = ref(true);
  const agentFocusProblem = ref<string>();
  const isOpeningFocus = ref(false);
  const agentFocusPlan = computed(() => agentFocus.value && buildAgentFocusPlan(report, agentFocus.value));
  let lastText = '';
  let openingText: string | undefined;
  let pollTimer: number | undefined;

  function applyFocusText(text: string): void {
    lastText = text;

    try {
      agentFocus.value = parseAgentFocus(text);
      agentFocusProblem.value = undefined;
    } catch (error) {
      agentFocusProblem.value = String(error);
    }
  }

  async function loadAgentFocus(): Promise<void> {
    const response = await fetch('/api/focus', { cache: 'no-store' });

    agentFocusOnline.value = response.ok;

    if (!response.ok) {
      return;
    }

    const text = await response.text();

    openingText ??= text;

    if (text !== lastText) {
      isOpeningFocus.value = text === openingText;
      applyFocusText(text);
    }
  }

  const loadAgentFocusQuietly = () => loadAgentFocus().catch(() => (agentFocusOnline.value = false));

  onMounted(() => {
    if (!served) {
      return;
    }

    void loadAgentFocusQuietly();
    pollTimer = window.setInterval(() => void loadAgentFocusQuietly(), FOCUS_POLL_MS);
  });
  onBeforeUnmount(() => window.clearInterval(pollTimer));

  return { agentFocus, agentFocusPlan, agentFocusOnline, agentFocusProblem, isOpeningFocus };
}
