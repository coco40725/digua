<script setup lang="ts">
import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardCheckId } from '../filter/architecture-guards';
import { useReviewContext } from '../composables/useReviewState';
import ChecksBoundaries from './ChecksBoundaries.vue';
import ChecksCodeRules from './ChecksCodeRules.vue';
import ChecksCycles from './ChecksCycles.vue';
import ChecksUntested from './ChecksUntested.vue';

const PANELS: Record<GuardCheckId, Component> = { cycles: ChecksCycles, boundaries: ChecksBoundaries, untested: ChecksUntested, codeRules: ChecksCodeRules };

const state = useReviewContext();
const { t } = useI18n();
const check = computed(() => state.guards.value.checks.find((candidate) => candidate.id === state.selectedCheckId.value));
</script>

<template>
  <section class="checks-pane" :aria-label="t('guards.tab')">
    <article v-if="check" :key="check.id" class="check-detail">
      <h2>{{ t(`guards.checks.${check.id}`) }}</h2>
      <p class="lead">{{ check.summary }}</p>
      <component :is="PANELS[check.id]" :findings="check.findings" />
    </article>
  </section>
</template>

<style scoped src="./checks-pane.css"></style>
