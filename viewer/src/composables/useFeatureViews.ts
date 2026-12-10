import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  findNewestFeatureView, listChangedFeatureViews, parseFeatureView, parseFeatureViewList, type FeatureViewData, type FeatureViewListing,
} from '../view-data/feature-view';

const VIEWS_POLL_MS = 2000;

export async function fetchFeatureViewList(): Promise<FeatureViewListing[]> {
  const response = await fetch('/api/views', { cache: 'no-store' });

  if (!response.ok) {
    throw new Error(`/api/views answered ${response.status}`);
  }

  return parseFeatureViewList(await response.text());
}

export async function fetchFeatureView(name: string): Promise<FeatureViewData> {
  const response = await fetch(`/api/views/${encodeURIComponent(name)}`, { cache: 'no-store' });

  if (!response.ok) {
    throw new Error(`/api/views/${name} answered ${response.status}: ${await response.text()}`);
  }

  return parseFeatureView(await response.text());
}

export function useFeatureViews(served: boolean) {
  const featureViews = ref<FeatureViewListing[]>([]);
  const changedFeatureViews = ref<string[]>([]);
  const featureViewsOnline = ref(true);
  const newestFeatureView = computed(() => findNewestFeatureView(featureViews.value));
  let pollTimer: number | undefined;

  async function loadFeatureViews(): Promise<void> {
    const listings = await fetchFeatureViewList();

    changedFeatureViews.value = listChangedFeatureViews(featureViews.value, listings);
    featureViews.value = listings;
    featureViewsOnline.value = true;
  }

  const loadFeatureViewsQuietly = () => loadFeatureViews().catch(() => (featureViewsOnline.value = false));

  onMounted(() => {
    if (!served) {
      return;
    }

    void loadFeatureViewsQuietly();
    pollTimer = window.setInterval(() => void loadFeatureViewsQuietly(), VIEWS_POLL_MS);
  });
  onBeforeUnmount(() => window.clearInterval(pollTimer));

  return { featureViews, changedFeatureViews, newestFeatureView, featureViewsOnline, fetchFeatureView };
}
