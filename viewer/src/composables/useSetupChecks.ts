import { onMounted, ref, watch, type Ref } from 'vue';
import { parseSetupChecks, type SetupCheck } from '../start/setup-checks';

export function useSetupChecks(locale: () => string): Ref<SetupCheck[]> {
  const checks = ref<SetupCheck[]>([]);

  async function loadChecks(): Promise<void> {
    try {
      const response = await fetch('/api/doctor', { cache: 'no-store' });

      checks.value = response.ok ? parseSetupChecks(await response.text()) : [];
    } catch {
      checks.value = [];
    }
  }

  onMounted(() => void loadChecks());
  watch(locale, () => void loadChecks());

  return checks;
}
