<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useFolderPicker } from '../composables/useFolderPicker';
import { isInsidePlace, listFolderCrumbs, type FolderPlace } from '../start/folder-picker';

const emit = defineEmits<{ pick: [path: string] }>();
const { t } = useI18n();
const picker = useFolderPicker();
const crumbs = computed(() => (picker.listing.value ? listFolderCrumbs(picker.listing.value.path) : []));
const isLastCrumb = (index: number) => index === crumbs.value.length - 1;
const isCurrentPlace = (place: FolderPlace) => (picker.listing.value ? isInsidePlace(picker.listing.value.path, place) : false);

const describePlaceCurrent = (place: FolderPlace) => (isCurrentPlace(place) ? 'location' : undefined);

function openParentFolder(): Promise<void> {
  return picker.openFolder(picker.listing.value?.parent ?? null);
}

function selectCurrentFolder(): void {
  if (picker.listing.value) emit('pick', picker.listing.value.path);
}
</script>

<template>
  <div class="folder-picker" :aria-busy="picker.busy.value">
    <nav v-if="picker.listing.value && picker.listing.value.places.length > 0" class="places" :aria-label="t('start.folderPicker.places')">
      <button
        v-for="place in picker.listing.value.places"
        :key="place.path"
        type="button"
        class="place"
        :class="{ active: isCurrentPlace(place) }"
        :aria-current="describePlaceCurrent(place)"
        :title="place.path"
        @click="picker.openFolder(place.path)"
      >
        {{ place.label }}
      </button>
    </nav>
    <div class="folder-bar">
      <button type="button" class="icon-button" :disabled="!picker.listing.value?.parent" :aria-label="t('start.folderPicker.up')" :title="t('start.folderPicker.up')" @click="openParentFolder">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>
      </button>
      <nav class="crumbs code" :aria-label="t('start.folderPicker.crumbs')">
        <template v-for="(crumb, index) in crumbs" :key="crumb.path">
          <span v-if="index > 1" class="crumb-separator" aria-hidden="true">/</span>
          <span v-if="isLastCrumb(index)" class="crumb current" aria-current="location">{{ crumb.name }}</span>
          <button v-else type="button" class="crumb" @click="picker.openFolder(crumb.path)">{{ crumb.name }}</button>
        </template>
      </nav>
      <button v-if="picker.listing.value?.isRepository" type="button" class="action" @click="selectCurrentFolder">{{ t('start.folderPicker.pickRepository') }}</button>
    </div>
    <p v-if="picker.error.value" class="error folder-message" role="alert">{{ picker.error.value }}</p>
    <ul v-else-if="picker.listing.value && picker.listing.value.folders.length > 0" class="folders">
      <li v-for="folder in picker.listing.value.folders" :key="folder.path" class="folder-row" :class="{ repository: folder.isRepository }">
        <button type="button" class="folder-open" @click="picker.openFolder(folder.path)">
          <svg class="folder-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.75 3.5h4l1.5 1.5h7v7.75H1.75z" /></svg>
          <span class="folder-name">{{ folder.name }}</span>
          <span v-if="folder.isRepository" class="repo-tag">git</span>
        </button>
        <button v-if="folder.isRepository" type="button" class="action compact" @click="emit('pick', folder.path)">{{ t('start.folderPicker.pick') }}</button>
      </li>
    </ul>
    <p v-else-if="picker.listing.value" class="hint folder-message">{{ t('start.folderPicker.empty') }}</p>
  </div>
</template>
