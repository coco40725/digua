<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GuardCheck, GuardFinding } from '../filter/architecture-guards';
import ChecksSourceGroup from './ChecksSourceGroup.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{ check: GuardCheck }>();
const emit = defineEmits<{ locate: [finding: GuardFinding]; inspect: [finding: GuardFinding] }>();
const { t } = useI18n();
const query = ref('');

watch(() => props.check.id, () => {
  query.value = '';
});

const filteredFindings = computed(() => {
  const needle = query.value.trim().toLowerCase();

  if (needle === '') return props.check.findings;

  return props.check.findings.filter((finding) => finding.title.toLowerCase().includes(needle) || finding.reason.toLowerCase().includes(needle) || finding.detail.toLowerCase().includes(needle));
});

const hasSourceSection = computed(() => props.check.id === 'boundaries' || props.check.id === 'framework-guards' || props.check.sourceGroups.length > 0);
const hasFindingsSection = computed(() => props.check.id === 'cycles' || props.check.id === 'boundaries' || props.check.id === 'test-coverage');

function emitLocate(finding: GuardFinding): void {
  emit('locate', finding);
}

function emitInspect(finding: GuardFinding): void {
  emit('inspect', finding);
}
</script>

<template>
  <article class="check-detail">
    <div class="detail-head">
      <div class="detail-title-row">
        <h2>{{ t(check.titleKey) }}</h2>
        <span class="status-pill" :class="check.status">{{ t(`guards.status.${check.status}`) }}</span>
      </div>
      <p class="detail-desc">{{ t(check.descriptionKey) }}</p>
    </div>

    <section v-if="hasSourceSection" class="detail-block">
      <h3>{{ t('guards.detail.sourcesTitle') }}</h3>
      <p v-if="check.sourceGroups.length > 0" class="detail-note">{{ t('guards.detail.sourcesNote') }}</p>
      <ul v-if="check.sourceGroups.length > 0" class="source-list">
        <ChecksSourceGroup v-for="group in check.sourceGroups" :key="group.id" :group="group" />
      </ul>
      <p v-else class="empty-callout" :class="check.status">{{ t('guards.detail.noSourcesUncovered') }}</p>
    </section>

    <section v-if="hasFindingsSection" class="detail-block">
      <div class="findings-head">
        <h3>{{ t('guards.detail.findingsTitle') }} <span class="count-chip">{{ check.findings.length }}</span></h3>
        <input
          v-if="check.findings.length > 6"
          v-model="query"
          type="search"
          class="finding-search"
          :placeholder="t('guards.detail.searchFindings')"
          autocomplete="off"
          spellcheck="false"
        >
      </div>
      <p v-if="check.findings.length === 0 && check.status === 'uncovered'" class="empty-callout uncovered">{{ t('guards.detail.noFindingsUncovered') }}</p>
      <p v-else-if="check.findings.length === 0" class="empty-callout pass">{{ t('guards.detail.noFindingsPass') }}</p>
      <p v-else-if="filteredFindings.length === 0" class="empty-callout">{{ t('guards.detail.noMatch') }}</p>
      <ul v-else class="finding-list">
        <li v-for="finding in filteredFindings" :key="finding.id" class="finding-row">
          <div class="finding-text">
            <span class="finding-title">{{ finding.title }}</span>
            <span class="finding-reason" :class="finding.severity">{{ finding.reason }}</span>
            <span v-if="finding.detail" class="finding-detail code">{{ finding.detail }}</span>
          </div>
          <button v-if="finding.classKey" type="button" class="row-action" @click="emitInspect(finding)">{{ t('guards.detail.inspectClass') }}</button>
          <button v-if="finding.unitId" type="button" class="row-action primary" @click="emitLocate(finding)">{{ t('guards.detail.locateOnMap') }}<UiIcon name="arrow-right" :size="12" /></button>
        </li>
      </ul>
    </section>
  </article>
</template>

<style scoped src="./checks-pane.css"></style>
