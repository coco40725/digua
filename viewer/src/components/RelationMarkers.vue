<script setup lang="ts">
import { formatRelationMarkerId } from '../layout/relation-markers';
</script>

<template>
  <svg class="relation-markers" aria-hidden="true" focusable="false">
    <defs>
      <marker :id="formatRelationMarkerId('one')" viewBox="0 0 20 16" markerWidth="26" markerHeight="21" refX="20" refY="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
        <path class="mark" d="M11 2 V14 M15 2 V14" />
      </marker>
      <marker :id="formatRelationMarkerId('zero-or-one')" viewBox="0 0 20 16" markerWidth="26" markerHeight="21" refX="20" refY="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
        <circle class="mark hole" cx="7" cy="8" r="3.5" />
        <path class="mark" d="M15 2 V14" />
      </marker>
      <marker :id="formatRelationMarkerId('zero-or-many')" viewBox="0 0 20 16" markerWidth="26" markerHeight="21" refX="20" refY="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
        <circle class="mark hole" cx="5" cy="8" r="3.5" />
        <path class="mark" d="M20 1 L10 8 L20 15 M10 8 H20" />
      </marker>
    </defs>
  </svg>
</template>

<style scoped>
.relation-markers {
  position: absolute;
  width: 0;
  height: 0;
}

.mark {
  fill: none;
  stroke: var(--line);
  stroke: context-stroke;
  stroke-width: 1.4;
}

.hole {
  fill: var(--bg);
}
</style>
