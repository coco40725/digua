<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { listMatchingBranches } from '../start/branch-matches';

const props = defineProps<{ branches: readonly string[]; disabled?: boolean }>();
const branch = defineModel<string>({ required: true });
const listId = `branch-list-${useId()}`;
const open = ref(false);
const activeIndex = ref(-1);

const matches = computed(() => listMatchingBranches(props.branches, branch.value));
const shown = computed(() => open.value && matches.value.length > 0);
const activeId = computed(() => (shown.value && activeIndex.value >= 0 ? `${listId}-${activeIndex.value}` : undefined));

function openList(): void {
  if (props.disabled === true) return;

  open.value = true;
  activeIndex.value = matches.value.indexOf(branch.value);
}

function closeList(): void {
  open.value = false;
  activeIndex.value = -1;
}

function selectBranch(name: string): void {
  branch.value = name;
  closeList();
}

function moveActive(step: number): void {
  if (!shown.value) {
    openList();

    return;
  }

  const count = matches.value.length;

  activeIndex.value = (activeIndex.value + step + count) % count;
}

function selectActive(event: KeyboardEvent): void {
  const name = shown.value ? matches.value[activeIndex.value] : undefined;

  if (name === undefined) return;

  event.preventDefault();
  selectBranch(name);
}

function openTyped(): void {
  open.value = true;
  activeIndex.value = -1;
}

function moveDown(): void {
  moveActive(1);
}

function moveUp(): void {
  moveActive(-1);
}

function describeOptionId(index: number): string {
  return `${listId}-${index}`;
}
</script>

<template>
  <div class="branch-picker">
    <input
      v-model="branch"
      class="field code"
      role="combobox"
      :aria-expanded="shown"
      :aria-controls="listId"
      :aria-activedescendant="activeId"
      aria-autocomplete="list"
      :disabled="disabled"
      autocomplete="off"
      spellcheck="false"
      @focus="openList"
      @click="openList"
      @input="openTyped"
      @blur="closeList"
      @keydown.down.prevent="moveDown"
      @keydown.up.prevent="moveUp"
      @keydown.enter="selectActive"
      @keydown.esc="closeList"
    >
    <ul v-show="shown" :id="listId" class="branch-options" role="listbox">
      <li
        v-for="(name, index) in matches"
        :id="describeOptionId(index)"
        :key="name"
        role="option"
        class="branch-option code"
        :class="{ active: index === activeIndex, current: name === branch }"
        :aria-selected="name === branch"
        @mousedown.prevent="selectBranch(name)"
      >
        {{ name }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.branch-picker {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.branch-options {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  left: 0;
  z-index: 20;
  max-height: 264px;
  margin: 0;
  padding: 4px;
  overflow-y: auto;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--card);
  box-shadow: 0 8px 24px var(--shadow);
  list-style: none;
}

.branch-option {
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  color: var(--ink);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
  cursor: pointer;
}

.branch-option:hover,
.branch-option.active {
  background: var(--card-hover);
  color: var(--ink-strong);
}

.branch-option.current {
  color: var(--accent);
  font-weight: 600;
}
</style>
