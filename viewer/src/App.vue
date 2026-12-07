<script setup lang="ts">
import type { ImpactReport } from './lib/report-model';

defineProps<{ report: ImpactReport }>();
</script>

<template>
  <main class="app">
    <h1>digua 影響報告</h1>
    <p>{{ report.changes.length }} 個改動</p>
  </main>
</template>
