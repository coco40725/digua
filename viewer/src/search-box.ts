import type { GraphView } from './graph-view.ts';
import { LAYER_LABELS } from './labels.ts';
import { createElement } from './sidebar.ts';

const MAX_RESULTS = 20;

export class SearchBox {
  readonly input: HTMLInputElement;
  readonly #results: HTMLElement;
  readonly #graphView: GraphView;

  constructor(container: HTMLElement, graphView: GraphView, onPicked: (id: string) => void) {
    this.#graphView = graphView;
    this.input = createElement('input', 'search-input');
    this.input.type = 'search';
    this.input.placeholder = '找節點（/）';
    this.input.setAttribute('aria-label', '找節點');
    this.#results = createElement('ul', 'search-results');
    this.#results.hidden = true;
    this.input.addEventListener('input', () => this.#renderResults(onPicked));
    this.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        this.#results.querySelector('button')?.click();
      }

      if (event.key === 'Escape') {
        this.close();
      }
    });
    container.append(this.input, this.#results);
  }

  focus(): void {
    this.input.focus();
    this.input.select();
  }

  close(): void {
    this.#results.hidden = true;
    this.input.blur();
  }

  #renderResults(onPicked: (id: string) => void): void {
    const query = this.input.value.trim().toLowerCase();
    const matches = query.length === 0 ? [] : this.#graphView.listNodes().filter((node) => `${node.name} ${node.entrypoint?.route ?? ''}`.toLowerCase().includes(query)).slice(0, MAX_RESULTS);

    this.#results.replaceChildren(
      ...matches.map((node) => {
        const button = createElement('button', 'search-result', `${node.entrypoint?.route ?? node.name}`);

        button.type = 'button';
        button.append(createElement('span', 'search-layer', LAYER_LABELS[node.layer]));
        button.addEventListener('click', () => {
          this.close();
          onPicked(node.id);
        });

        const item = createElement('li', '');

        item.append(button);

        return item;
      }),
    );
    this.#results.hidden = query.length === 0;

    if (query.length > 0 && matches.length === 0) {
      this.#results.append(createElement('li', 'empty', '圖上沒有符合的節點'));
    }
  }
}
