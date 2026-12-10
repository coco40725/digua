<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReviewContext } from '../composables/useReviewState';
import { classifyMember } from '../lib/card-icons';
import { CHANGE_LABELS } from '../lib/labels';
import { mapMemberChanges } from '../lib/member-changes';
import type { ReviewChangeKind } from '../lib/review-changes';
import { formatSourceUrl } from '../lib/symbol-details';
import CodeText from './CodeText.vue';
import DetailHeader from './DetailHeader.vue';
import DetailSection from './DetailSection.vue';
import DocBlock from './DocBlock.vue';
import KindIcon from './KindIcon.vue';
import PathCrumbs from './PathCrumbs.vue';

const props = defineProps<{ classKey: string }>();
const state = useReviewContext();
const { t } = useI18n();
const found = computed(() => state.report.architecture?.map.projects
  .flatMap((project) => project.modules.map((module) => ({ project, module })))
  .flatMap(({ project, module }) => module.classes.map((cls) => ({ project, module, cls })))
  .find(({ cls }) => cls.key === props.classKey));
const documentation = computed(() => state.report.docs?.[props.classKey]);
const memberChanges = computed(() => (found.value ? mapMemberChanges(found.value.cls, state.changes) : new Map<string, ReviewChangeKind>()));

function describeMemberChange(member: string): string | undefined {
  const kind = memberChanges.value.get(member);

  return kind === undefined ? undefined : t('details.classDetails.memberChange', { change: CHANGE_LABELS[kind] });
}

function findMemberIcon(member: string) {
  return classifyMember({ name: member, region: found.value?.project.region ?? 'frontend', signature: found.value?.cls.member_signatures?.[member] });
}
const sourceUrl = computed(() => found.value && formatSourceUrl(state.report, { path: found.value.cls.path, start_line: 1, end_line: 1 }));
</script>

<template>
  <article v-if="found" class="details">
    <DetailHeader :trail="[found.project.name, found.module.name]" :title="found.cls.name" :tags="[]" :summary="documentation?.summary" :source-url="sourceUrl" />
    <DocBlock v-if="documentation" :documentation="documentation" scope="class" />
    <DetailSection v-if="found.cls.members.length > 0" id="class.members" :title="t('details.classDetails.members')" :count="found.cls.members.length">
      <ul class="entries members">
        <li v-for="member in found.cls.members" :key="member" class="member" :class="memberChanges.get(member)" :title="describeMemberChange(member)">
          <KindIcon class="member-icon" :name="findMemberIcon(member)" :size="13" />
          <CodeText class="code member-code" :text="found.cls.member_signatures?.[member] ?? member" />
          <span v-if="found.cls.member_summaries?.[member]" class="member-summary">{{ found.cls.member_summaries[member] }}</span>
        </li>
      </ul>
    </DetailSection>
    <DetailSection id="class.location" :title="t('details.shared.location')">
      <dl class="facts">
        <dt>{{ t('details.shared.file') }}</dt>
        <dd><PathCrumbs :path="found.cls.path" /></dd>
        <dt>class key</dt>
        <dd class="code faint">{{ classKey }}</dd>
      </dl>
    </DetailSection>
  </article>
</template>

<style scoped src="./details.css"></style>
