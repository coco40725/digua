<script setup lang="ts">
import { computed } from 'vue';
import { useReviewContext } from '../composables/useReviewState';
import { collectAffectedCards } from '../lib/affected-cards';
import { formatSourceUrl, type DetailTag } from '../lib/symbol-details';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';
import DocBlock from './DocBlock.vue';

const props = defineProps<{ classKey: string }>();
const state = useReviewContext();
const affected = collectAffectedCards(state.report, state.changes);
const found = computed(() => state.report.system_map?.projects
  .flatMap((project) => project.modules.map((module) => ({ project, module })))
  .flatMap(({ project, module }) => module.classes.map((cls) => ({ project, module, cls })))
  .find(({ cls }) => cls.key === props.classKey));
const documentation = computed(() => state.report.docs?.[props.classKey]);
const sourceUrl = computed(() => found.value && formatSourceUrl(state.report, { path: found.value.cls.path, start_line: 1, end_line: 1 }));
const tags = computed<DetailTag[]>(() => {
  if (affected.changed.has(props.classKey)) {
    return [{ label: '修改', tone: 'change', hint: '這次 MR 改到這個類別' }];
  }

  return affected.reached.has(props.classKey) ? [{ label: '間接影響', tone: 'plain', hint: '這個類別沒改，但會呼叫到這次改動的方法' }] : [];
});
</script>

<template>
  <article v-if="found" class="details">
    <DetailHeader :trail="[found.project.name, found.module.name]" :title="found.cls.name" :tags="tags" :summary="documentation?.summary" :source-url="sourceUrl" />
    <DocBlock v-if="documentation" :documentation="documentation" scope="class" />
    <DetailSection v-if="found.cls.members.length > 0" id="class.members" title="成員" :count="found.cls.members.length">
      <ul class="entries members">
        <li v-for="member in found.cls.members" :key="member" class="member">
          <span class="code member-code">{{ found.cls.member_signatures?.[member] ?? member }}</span>
          <span v-if="found.cls.member_summaries?.[member]" class="member-summary">{{ found.cls.member_summaries[member] }}</span>
        </li>
      </ul>
    </DetailSection>
    <DetailSection id="class.location" title="位置">
      <dl class="facts">
        <dt>檔案</dt>
        <dd>{{ found.cls.path }}</dd>
        <dt>class key</dt>
        <dd class="code faint">{{ classKey }}</dd>
      </dl>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
