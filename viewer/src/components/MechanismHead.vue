<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';

const { t } = useI18n();
const state = useReviewContext();
const isEmpty = computed(() => state.mechanismStructure.value?.cards.length === 0);
</script>

<template>
  <p>{{ t('canvas.mechanism.hint') }}</p>
  <p v-if="state.mechanismProblem.value" class="mechanism-problem" role="alert">{{ t('canvas.mechanism.failed', { message: state.mechanismProblem.value }) }}</p>
  <p v-else-if="isEmpty">{{ t('canvas.mechanism.empty') }}</p>
  <section v-if="state.mechanismBreaks.value.length > 0" class="mechanism-breaks">
    <h3>{{ t('canvas.mechanism.breaksTitle') }}</h3>
    <ul>
      <li v-for="(line, index) in state.mechanismBreaks.value" :key="index">{{ line }}</li>
    </ul>
  </section>
</template>

<style scoped>
p {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 12px;
}

.mechanism-problem {
  color: var(--problem);
}

.mechanism-breaks {
  margin-top: var(--space-2);
}

.mechanism-breaks h3 {
  margin: 0;
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
}

.mechanism-breaks ul {
  margin: 2px 0 0;
  padding-left: var(--space-4);
  color: var(--muted);
  font-size: 12px;
  overflow-wrap: anywhere;
}
</style>
