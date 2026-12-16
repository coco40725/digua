<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useDetailSections } from '../composables/useDetailSections';
import { useReviewContext } from '../composables/useReviewState';
import { useSourcePreview } from '../composables/useSourcePreview';
import CodeText from './CodeText.vue';
import DetailSection from './DetailSection.vue';

const props = withDefaults(defineProps<{ sectionId: string; path: string; startLine?: number; endLine?: number; closed?: boolean; fileToggle?: boolean }>(), { startLine: undefined, endLine: undefined, closed: false, fileToggle: true });
const state = useReviewContext();
const sections = useDetailSections();
const { t } = useI18n();
const target = computed(() => ({ path: props.path, startLine: props.startLine, endLine: props.endLine }));
const hasRange = computed(() => props.startLine !== undefined);
const showFileToggle = computed(() => hasRange.value && props.fileToggle);
const enabled = computed(() => state.served.value && !sections.isCollapsed(props.sectionId, props.closed));
const { snippet, loading, error, showFullFile, toggleFullFile } = useSourcePreview(target, enabled);
const container = ref<HTMLElement>();
const copied = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | undefined;

const rangeEnd = computed(() => props.endLine ?? props.startLine);
const lineBadge = computed((): string | undefined => {
  const shown = snippet.value;

  if (shown === undefined || shown.lines.length === 0) return undefined;

  return `${shown.startLine}–${shown.endLine}`;
});
const fullFileLabel = computed(() => t(showFullFile.value ? 'details.source.methodOnly' : 'details.source.fullFile'));
const copyLabel = computed(() => t(copied.value ? 'details.source.copied' : 'details.source.copy'));

function isLineHighlighted(index: number): boolean {
  if (!showFullFile.value || props.startLine === undefined || rangeEnd.value === undefined || snippet.value === undefined) {
    return false;
  }

  const lineNumber = snippet.value.startLine + index;

  return lineNumber >= props.startLine && lineNumber <= rangeEnd.value;
}

function writeSourceCopy(): void {
  const text = snippet.value?.lines.join('\n');

  if (!text) return;

  void navigator.clipboard.writeText(text).then(() => {
    copied.value = true;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copied.value = false), 1400);
  });
}

function focusHighlightedLine(): void {
  if (!showFullFile.value) return;

  void nextTick(() => {
    container.value?.querySelector<HTMLElement>('.source-line.highlighted')?.scrollIntoView({ block: 'center' });
  });
}

watch([snippet, showFullFile], focusHighlightedLine);
</script>

<template>
  <DetailSection v-if="state.served.value" :id="sectionId" :title="t('details.source.title')" :count="lineBadge" :closed="closed">
    <template #aside>
      <div class="source-actions">
        <button v-if="showFileToggle" type="button" class="source-btn" :aria-pressed="showFullFile" @click="toggleFullFile">{{ fullFileLabel }}</button>
        <button type="button" class="source-btn" :aria-pressed="sections.wrapCode.value" :title="t('details.symbol.wrapTitle')" @click="sections.toggleWrap">{{ t('details.symbol.wrap') }}</button>
        <button v-if="snippet && snippet.lines.length > 0" type="button" class="source-btn" @click="writeSourceCopy">{{ copyLabel }}</button>
      </div>
    </template>
    <p v-if="loading && snippet === undefined" class="source-note">{{ t('details.source.loading') }}</p>
    <p v-else-if="error" class="source-note error">{{ error }}</p>
    <div v-else-if="snippet && snippet.lines.length > 0" ref="container" class="source-box code" :class="{ nowrap: !sections.wrapCode.value }">
      <div v-for="(line, index) in snippet.lines" :key="snippet.startLine + index" class="source-line" :class="{ highlighted: isLineHighlighted(index) }">
        <span class="line-no" aria-hidden="true">{{ snippet.startLine + index }}</span>
        <span class="line-text"><CodeText :text="line" /></span>
      </div>
    </div>
    <p v-else-if="snippet" class="source-note">{{ t('details.source.empty') }}</p>
    <p v-if="snippet?.truncated" class="source-note">{{ t('details.source.truncated', { shown: snippet.lines.length, total: snippet.totalLines }) }}</p>
  </DetailSection>
</template>

<style scoped>
.source-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.source-btn {
  padding: 2px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  font-size: var(--text-xs);
  cursor: pointer;
}

.source-btn:hover,
.source-btn[aria-pressed='true'] {
  border-color: var(--accent);
  color: var(--ink);
}

.source-box {
  max-height: 420px;
  overflow: auto;
  padding: var(--space-1) 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--code-bg);
  color: var(--text);
  font-size: var(--code-size);
  line-height: 1.6;
  tab-size: 4;
  user-select: text;
}

.source-box.nowrap .source-line {
  width: max-content;
  min-width: 100%;
}

.source-box.nowrap .line-text {
  white-space: pre;
}

.source-line {
  display: grid;
  grid-template-columns: 5ch minmax(0, 1fr);
  padding-right: var(--space-3);
}

.source-line.highlighted {
  background: var(--accent-soft);
}

.line-no {
  padding-right: 1.2ch;
  color: var(--diff-number);
  text-align: right;
  font-variant-numeric: tabular-nums;
  user-select: none;
}

.line-text {
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: break-word;
}

.source-note {
  margin: var(--space-2) 0 0;
  color: var(--muted);
  font-size: var(--text-xs);
}

.source-note.error {
  color: var(--change);
}
</style>
