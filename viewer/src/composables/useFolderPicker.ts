import { onMounted, ref } from 'vue';
import { parseFolderListing, type FolderListing } from '../start/folder-picker';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

async function fetchFolderListing(path: string | null): Promise<FolderListing> {
  const response = await fetch('/api/folders', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ path }) });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(text || `${response.status}`);
  }

  return parseFolderListing(text);
}

export function useFolderPicker() {
  const listing = ref<FolderListing>();
  const error = ref('');
  const busy = ref(false);

  async function openFolder(path: string | null): Promise<void> {
    error.value = '';
    busy.value = true;

    try {
      listing.value = await fetchFolderListing(path);
    } catch (failure) {
      error.value = failure instanceof Error ? failure.message : String(failure);
    } finally {
      busy.value = false;
    }
  }

  onMounted(() => void openFolder(null));

  return { listing, error, busy, openFolder };
}
