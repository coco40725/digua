<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import type { TestFeature, TestSide } from '../filter/test-catalog';
import { countExamples, countRules, groupTestAreas, type TestArea } from '../filter/test-search';
import type { TestLevel } from '../view-data/view-data';
import MatchedText from './MatchedText.vue';
import UiIcon, { type UiIconName } from './UiIcon.vue';

const SIDES: readonly TestSide[] = ['backend', 'frontend', 'both'];
const LEVELS: readonly TestLevel[] = ['unit', 'integration', 'e2e', 'unknown'];

const { tests, select } = useReviewContext();
const { t } = useI18n();
const { query, side, level, isPlain, isSearching, activeFeature } = tests;
const openAreas = ref<ReadonlySet<string>>(new Set());
const areas = computed(() => groupTestAreas(tests.shownFeatures.value));
const presentSides = computed(() => SIDES.filter((entry) => tests.features.value.some((feature) => feature.rules.some((rule) => rule.examples.some((example) => example.side === entry)))));
const presentLevels = computed(() => LEVELS.filter((entry) => tests.features.value.some((feature) => feature.rules.some((rule) => rule.examples.some((example) => example.level === entry)))));
const sideChips = computed(() => (presentSides.value.length < 2 ? [] : [undefined, ...presentSides.value].map((value) => ({ value, label: value === undefined ? t('tests.all') : t(`tests.side.${value}`), count: tests.countFiltered({ side: value }) }))));
const levelChips = computed(() => (presentLevels.value.length < 2 ? [] : [undefined, ...presentLevels.value].map((value) => ({ value, label: value === undefined ? t('tests.all') : t(`tests.level.${value}`), count: tests.countFiltered({ level: value }) }))));
const canSwitch = computed(() => tests.hasRules.value && tests.catalog.value.plain.length > 0);
const switchLabel = computed(() => (tests.showUnruled.value ? t('tests.backToRules') : t('tests.unruled')));

const countFeatures = (features: readonly TestFeature[]) => (isPlain.value ? countExamples(features) : countRules(features));
const isAreaOpen = (area: TestArea) => isSearching.value || openAreas.value.has(area.name);
const describeAreaIcon = (area: TestArea): UiIconName => (isAreaOpen(area) ? 'chevron-down' : 'chevron-right');
const listVisibleFeatures = (area: TestArea) => (isAreaOpen(area) ? area.features : []);
const describeCurrent = (feature: TestFeature) => (feature.key === activeFeature.value?.key ? 'page' : undefined);

watch(() => activeFeature.value?.area, (area) => {
  if (area !== undefined) openAreas.value = new Set([...openAreas.value, area]);
}, { immediate: true });

function selectSide(value: TestSide | undefined): void {
  side.value = value;
}

function selectLevel(value: TestLevel | undefined): void {
  level.value = value;
}

function toggleArea(area: TestArea): void {
  const next = new Set(openAreas.value);

  if (!next.delete(area.name)) next.add(area.name);

  openAreas.value = next;
}

function openFeature(feature: TestFeature): void {
  tests.openFeature(feature.key);
  select(undefined);
}

function toggleCatalog(): void {
  tests.toggleUnruled();
  select(undefined);
}
</script>

<template>
  <nav class="tests-sidebar" :class="{ plain: isPlain }" :aria-label="t('tests.tab')">
    <div class="controls">
      <input v-model="query" type="search" class="search" :placeholder="t('tests.search')" :aria-label="t('tests.search')" />
      <div v-if="sideChips.length > 0" class="chips" role="group" :aria-label="t('tests.sideFilter')">
        <button v-for="chip in sideChips" :key="chip.label" type="button" class="chip" :class="{ active: side === chip.value }" :aria-pressed="side === chip.value" @click="selectSide(chip.value)">{{ chip.label }} <span class="count">{{ chip.count }}</span></button>
      </div>
      <div v-if="levelChips.length > 0" class="chips" role="group" :aria-label="t('tests.levelFilter')">
        <button v-for="chip in levelChips" :key="chip.label" type="button" class="chip" :class="{ active: level === chip.value }" :aria-pressed="level === chip.value" @click="selectLevel(chip.value)">{{ chip.label }} <span class="count">{{ chip.count }}</span></button>
      </div>
    </div>
    <div class="tree">
      <section v-for="area in areas" :key="area.name">
        <button type="button" class="row area" :aria-expanded="isAreaOpen(area)" @click="toggleArea(area)">
          <UiIcon :name="describeAreaIcon(area)" :size="12" />
          <MatchedText class="name" :text="area.name || t('tests.rootFolder')" :query="query" />
          <span class="count">{{ countFeatures(area.features) }}</span>
        </button>
        <button v-for="feature in listVisibleFeatures(area)" :key="feature.key" type="button" class="row feature" :aria-current="describeCurrent(feature)" @click="openFeature(feature)">
          <MatchedText class="name" :text="feature.name" :query="query" />
          <span class="count">{{ countFeatures([feature]) }}</span>
        </button>
      </section>
    </div>
    <div v-if="canSwitch" class="switch">
      <button type="button" class="row" @click="toggleCatalog">
        <span class="name">{{ switchLabel }}</span>
        <span class="count">{{ tests.otherCount.value }}</span>
      </button>
    </div>
  </nav>
</template>

<style scoped src="./tests-sidebar.css"></style>
