import { computed, ref } from 'vue';
import { countUnreadNotes, mapNotesToCards, type Note } from '../lib/note-cards';
import type { ImpactReport } from '../lib/report-model';

export function useNotes(report: ImpactReport) {
  const notes = ref<Note[]>([]);
  const notePlacement = computed(() => mapNotesToCards(notes.value, report));
  const served = ref(false);
  const serveOnline = ref(true);
  const seenNoteIds = ref(new Set<string>());
  const unreadNoteCount = computed(() => countUnreadNotes(notes.value, seenNoteIds.value));

  function markNotesSeen(): void {
    seenNoteIds.value = new Set(notes.value.map((note) => note.id));
  }

  return { notes, notePlacement, served, serveOnline, unreadNoteCount, markNotesSeen };
}
