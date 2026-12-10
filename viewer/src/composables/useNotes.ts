import { computed, ref } from 'vue';
import { countUnreadNotes, mapNotesToCards, type Note } from '../filter/note-cards';
import type { ViewData } from '../view-data/view-data';

export function useNotes(report: ViewData) {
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
