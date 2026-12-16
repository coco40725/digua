import { computed, ref, watch, type Ref } from 'vue';
import { addRouteActions, buildMechanismStructure, findMechanismSymbol, listMechanismBreaks } from '../layout/mechanism-canvas';
import type { CatalogEntry } from '../view-data/entry-catalog';
import { findNode } from '../view-data/lookups';
import type { Mechanism } from '../view-data/mechanism';
import { buildMechanismCatalog } from '../view-data/mechanism-catalog';
import type { ViewData, ViewNode } from '../view-data/view-data';
import type { ReportMode } from './useCanvasNavigation';

export interface MechanismSources {
  report: ViewData;
  mode: Ref<ReportMode>;
  catalog: readonly CatalogEntry[];
  architecturePathKeys: Ref<Set<string>>;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function findRouteEntry(sources: MechanismSources, symbol: string): CatalogEntry | undefined {
  const entrypoint = findNode(sources.report, symbol)?.entrypoint;

  if (entrypoint === undefined) {
    return undefined;
  }

  const key = `${entrypoint.kind}:${entrypoint.route}`;

  return sources.catalog.find((entry) => entry.key === key && entry.paths.length > 0);
}

async function fetchMechanism(seeds: readonly string[]): Promise<Mechanism> {
  const response = await fetch('/api/mechanism', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ seeds: seeds.join(' ') }) });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return (await response.json()) as Mechanism;
}

function useMechanismAnswer(seeds: Ref<string[]>) {
  const mechanism = ref<Mechanism>();
  const mechanismPending = ref(false);
  const mechanismProblem = ref<string>();
  let latestRequest = 0;

  watch(seeds, async (current) => {
    const request = ++latestRequest;

    mechanism.value = undefined;
    mechanismProblem.value = undefined;
    mechanismPending.value = current.length > 0;
    if (current.length === 0) return;

    try {
      const answer = await fetchMechanism(current);

      if (request === latestRequest) mechanism.value = answer;
    } catch (error) {
      if (request === latestRequest) mechanismProblem.value = error instanceof Error ? error.message : String(error);
    } finally {
      if (request === latestRequest) mechanismPending.value = false;
    }
  });

  return { mechanism, mechanismPending, mechanismProblem };
}

export function useMechanismView(sources: MechanismSources) {
  const mechanismCatalog = buildMechanismCatalog(sources.report);
  const mechanismSeeds = ref<string[]>([]);
  const answer = useMechanismAnswer(mechanismSeeds);
  const isMechanismView = computed(() => sources.mode.value === 'architecture' && mechanismSeeds.value.length > 0);
  const mechanismStructure = computed(() => {
    const current = answer.mechanism.value;

    if (current === undefined) return undefined;

    const structure = buildMechanismStructure(current);
    const routeSymbols = new Set(structure.cards.flatMap((card) => (card.mapTarget !== undefined && findRouteEntry(sources, card.mapTarget) !== undefined ? [card.mapTarget] : [])));

    return addRouteActions(structure, routeSymbols);
  });
  const mechanismBreaks = computed(() => (answer.mechanism.value === undefined ? [] : listMechanismBreaks(answer.mechanism.value)));

  watch(sources.architecturePathKeys, (keys) => {
    if (keys.size > 0 && mechanismSeeds.value.length > 0) mechanismSeeds.value = [];
  });

  function toggleMechanismSeed(seed: string): void {
    const isChecked = mechanismSeeds.value.includes(seed);

    if (!isChecked) sources.architecturePathKeys.value = new Set();
    mechanismSeeds.value = isChecked ? mechanismSeeds.value.filter((known) => known !== seed) : [...mechanismSeeds.value, seed];
  }

  function removeMechanismSeeds(): void {
    mechanismSeeds.value = [];
  }

  function openMechanismRoute(cardId: string): boolean {
    const symbol = findMechanismSymbol(cardId);
    const entry = symbol === undefined ? undefined : findRouteEntry(sources, symbol);

    if (entry === undefined) return false;

    sources.architecturePathKeys.value = new Set(entry.paths.map((path) => path.key));

    return true;
  }

  function findMechanismNode(targetId: string): ViewNode | undefined {
    const symbol = findMechanismSymbol(targetId);

    return symbol === undefined ? undefined : findNode(sources.report, symbol);
  }

  const mechanismCount = computed(() => (isMechanismView.value ? mechanismSeeds.value.length : 0));

  return { mechanismCatalog, mechanismSeeds, ...answer, isMechanismView, mechanismStructure, mechanismBreaks, mechanismCount, toggleMechanismSeed, removeMechanismSeeds, openMechanismRoute, findMechanismNode };
}
