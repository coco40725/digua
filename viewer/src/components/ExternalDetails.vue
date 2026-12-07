<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { describeSymbolName, EXTERNAL_KIND_LABELS, type DetailTag } from '../lib/symbol-details';
import DetailCode from './DetailCode.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';

const props = defineProps<{ service: string }>();
const state = useReviewContext();
const calls = computed(() => (state.report.external_calls ?? []).filter((call) => call.service === props.service));
const guessed = computed(() => calls.value.some((call) => call.heuristic));
const trail = computed(() => ['外部服務', ...new Set(calls.value.map((call) => EXTERNAL_KIND_LABELS[call.kind]))]);
const tags = computed<DetailTag[]>(() => (guessed.value ? [{ label: '推測', tone: 'guess', hint: '服務名稱是推出來的' }] : []));
const summary = computed(() => (guessed.value
  ? '服務名稱是從設定檔或 SDK 型別推出來的，digua 沒有實際追進對方的程式。'
  : 'digua 只追到呼叫出去的地方，對方系統裡面做了什麼追不到。'));
</script>

<template>
  <article class="details">
    <DetailHeader :trail="trail" :title="service" :tags="tags" :summary="summary" />
    <DetailSection v-if="calls.length > 0" id="external.callers" title="呼叫它的地方" :count="calls.length">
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
