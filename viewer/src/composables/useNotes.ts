import { computed, ref } from 'vue';
import { mapNotesToCards, type Note } from '../lib/note-cards';
import type { ImpactReport } from '../lib/report-model';

export function useNotes(report: ImpactReport) {
  const notes = ref<Note[]>([]);
  const notePlacement = computed(() => mapNotesToCards(notes.value, report));
  const serveOnline = ref(true);

  return { notes, notePlacement, serveOnline };
}
