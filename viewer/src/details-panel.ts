import type { GraphView } from './graph-view.ts';
import { CHANGE_LABELS, ENTRYPOINT_LABELS, LAYER_LABELS } from './labels.ts';
import type { GraphNode } from './report-model.ts';
import { createButton, createElement } from './sidebar.ts';

export class DetailsPanel {
  readonly #container: HTMLElement;
  readonly #graphView: GraphView;

  constructor(container: HTMLElement, graphView: GraphView) {
    this.#container = container;
    this.#graphView = graphView;
    this.show(undefined);
  }

  show(node: GraphNode | undefined): void {
    this.#container.hidden = node === undefined;

    if (node === undefined) {
      this.#container.replaceChildren();

      return;
    }

    const counts = this.#graphView.countNeighbors(node.id);
    const facts = createElement('dl', 'facts');

    appendFact(facts, '這一層', LAYER_LABELS[node.layer]);
    appendFact(facts, '種類', node.kind ?? '資料表');
    appendFact(facts, '位置', node.location === undefined ? undefined : `${node.location.path}:${node.location.start_line}`);
    appendFact(facts, '入口', node.entrypoint === undefined ? undefined : `${ENTRYPOINT_LABELS[node.entrypoint.kind] ?? node.entrypoint.kind} ${node.entrypoint.route}`);
    appendFact(facts, '改動', node.change === undefined ? undefined : CHANGE_LABELS[node.change]);
    appendFact(facts, '上一層／下一層', `${counts.upstream}／${counts.downstream}`);

    this.#container.replaceChildren(
      createElement('h2', '', node.name),
      facts,
      this.#renderRelated('會影響的頁面', this.#graphView.listUpstream(node.id, 'page')),
      this.#renderRelated('會影響的後端入口', this.#graphView.listUpstream(node.id, 'backend-entry')),
      this.#renderRelated('往下碰到的資料表', this.#graphView.listDownstream(node.id, 'table')),
      createButton('複製 id', () => void navigator.clipboard?.writeText(node.id)),
    );
  }

  #renderRelated(title: string, nodes: GraphNode[]): HTMLElement {
    const section = createElement('section', 'related');

    if (nodes.length === 0) {
      return section;
    }

    const list = createElement('ul', '');

    for (const related of nodes.slice(0, 30)) {
      const button = createButton(related.entrypoint?.route ?? related.name, () => this.#graphView.focusNode(related.id));

      list.append(createElement('li', ''));
      list.lastElementChild?.append(button);
    }

    section.append(createElement('h3', '', `${title}（${nodes.length}）`), list);

    return section;
  }
}

function appendFact(list: HTMLElement, term: string, value: string | undefined): void {
  if (value === undefined) {
    return;
  }

  list.append(createElement('dt', '', term), createElement('dd', '', value));
}
