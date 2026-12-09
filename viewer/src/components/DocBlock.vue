<script setup lang="ts">
import { computed } from 'vue';
import type { SymbolDoc } from '../lib/report-model';
import DetailCode from './DetailCode.vue';
import CodeText from './CodeText.vue';
import DetailSection from './DetailSection.vue';

const props = defineProps<{ documentation: SymbolDoc; scope: string }>();
const params = computed(() => props.documentation.params ?? []);
const hasTable = computed(() => params.value.length > 0 || props.documentation.returns !== undefined);
</script>

<template>
  <DetailSection v-if="documentation.signature" :id="`${scope}.signature`" title="簽章">
    <DetailCode :text="documentation.signature" />
  </DetailSection>
  <DetailSection v-if="hasTable" :id="`${scope}.params`" title="參數與回傳" :count="params.length || undefined">
    <table class="params">
      <thead>
        <tr>
          <th scope="col">名稱</th>
          <th scope="col">型別</th>
          <th scope="col">說明</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="param in params" :key="param.name">
          <td class="code name tok-variable">{{ param.name }}</td>
          <td class="code type"><CodeText :text="param.type" /></td>
          <td>{{ param.description }}</td>
        </tr>
        <tr v-if="documentation.returns" class="returns">
          <td>回傳</td>
          <td class="code type"><CodeText :text="documentation.returns.type" /></td>
          <td>{{ documentation.returns.description }}</td>
        </tr>
      </tbody>
    </table>
  </DetailSection>
</template>

<style scoped>
.params {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-sm);
}

th {
  padding: 0 var(--space-4) var(--space-1) 0;
  color: var(--faint);
  font-size: var(--text-xs);
  font-weight: 400;
  text-align: left;
}

td {
  padding: 5px var(--space-4) 5px 0;
  border-top: 1px solid var(--border);
  color: var(--text);
  line-height: 1.55;
  vertical-align: baseline;
}

th:last-child,
td:last-child {
  width: 100%;
  padding-right: 0;
}

td.code {
  font-size: var(--code-size);
  white-space: nowrap;
}

.name {
  color: var(--ink);
}

.type {
  color: var(--accent);
}

.returns td:first-child {
  color: var(--muted);
}
</style>
