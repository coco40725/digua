<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { describeSymbolName, EXTERNAL_KIND_LABELS, type DetailTag } from '../view-data/symbol-details';
import DetailCode from './DetailCode.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';

const props = defineProps<{ service: string }>();
const state = useReviewContext();
const { t } = useI18n();
const calls = computed(() => (state.report.external_calls ?? []).filter((call) => call.service === props.service));
const guessed = computed(() => calls.value.some((call) => call.heuristic));
const trail = computed(() => [t('details.external.trail'), ...new Set(calls.value.map((call) => EXTERNAL_KIND_LABELS[call.kind]))]);
const tags = computed<DetailTag[]>(() => (guessed.value ? [{ label: t('details.shared.inferred'), tone: 'guess', hint: t('details.external.inferredHint') }] : []));
const summary = computed(() => (guessed.value
  ? t('details.external.summaryInferred')
  : t('details.external.summaryTraced')));
</script>

<template>
  <article class="details">
    <DetailHeader :trail="trail" :title="service" :tags="tags" :summary="summary" />
    <DetailSection v-if="calls.length > 0" id="external.callers" :title="t('details.external.callers')" :count="calls.length">
      <ul class="entries">
        <li v-for="call in calls" :key="call.from + call.target" class="entry">
          <p class="entry-head">
            <button class="link" @click="state.select({ kind: 'symbol', id: call.from })">{{ describeSymbolName(state.report, call.from) }}</button>
          </p>
          <DetailCode :text="call.target" />
        </li>
      </ul>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
