import type { Core } from 'cytoscape';
import type { NodeLayer } from './report-model.ts';
import { readThemeColors, type ThemeName } from './theme.ts';

export class Minimap {
  readonly canvas: HTMLCanvasElement;
  readonly #cy: Core;
  #theme: ThemeName;
  #isScheduled = false;

  constructor(container: HTMLElement, cy: Core, theme: ThemeName) {
    this.#cy = cy;
    this.#theme = theme;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'minimap';
    this.canvas.width = 220;
    this.canvas.height = 140;
    this.canvas.setAttribute('aria-label', '小地圖，點一下移到那裡');
    container.append(this.canvas);
    cy.on('viewport render layoutstop add remove', () => this.#schedule());
    this.canvas.addEventListener('pointerdown', (event) => this.#panTo(event));
    this.canvas.addEventListener('pointermove', (event) => {
      if (event.buttons === 1) {
        this.#panTo(event);
      }
    });
  }

  setTheme(theme: ThemeName): void {
    this.#theme = theme;
    this.#schedule();
  }

  toggle(): void {
    this.canvas.hidden = !this.canvas.hidden;
    this.#schedule();
  }

  #schedule(): void {
    if (this.#isScheduled || this.canvas.hidden) {
      return;
    }

    this.#isScheduled = true;
    requestAnimationFrame(() => {
      this.#isScheduled = false;
      this.#draw();
    });
  }

  #draw(): void {
    const context = this.canvas.getContext('2d');
    const box = this.#cy.elements(':visible').boundingBox();

    if (context === null || box.w === 0 || box.h === 0) {
      return;
    }

    const colors = readThemeColors(this.#theme);
    const mapping = this.#computeMapping(box);

    context.fillStyle = colors.canvas;
    context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.#cy.nodes(':visible').forEach((node) => {
      const nodeBox = node.boundingBox();

      context.fillStyle = node.data('change') === '' ? colors.layers[node.data('layer') as NodeLayer] : colors.changed;
      context.fillRect(mapping.offsetX + (nodeBox.x1 - box.x1) * mapping.scale, mapping.offsetY + (nodeBox.y1 - box.y1) * mapping.scale, Math.max(nodeBox.w * mapping.scale, 2), Math.max(nodeBox.h * mapping.scale, 2));
    });

    const extent = this.#cy.extent();
    const left = Math.max(mapping.offsetX + (extent.x1 - box.x1) * mapping.scale, 1);
    const top = Math.max(mapping.offsetY + (extent.y1 - box.y1) * mapping.scale, 1);
    const right = Math.min(mapping.offsetX + (extent.x2 - box.x1) * mapping.scale, this.canvas.width - 1);
    const bottom = Math.min(mapping.offsetY + (extent.y2 - box.y1) * mapping.scale, this.canvas.height - 1);

    context.strokeStyle = colors.path;
    context.lineWidth = 2;
    context.strokeRect(left, top, right - left, bottom - top);
  }

  #computeMapping(box: { w: number; h: number }): { scale: number; offsetX: number; offsetY: number } {
    const scale = Math.min(this.canvas.width / box.w, this.canvas.height / box.h);

    return { scale, offsetX: (this.canvas.width - box.w * scale) / 2, offsetY: (this.canvas.height - box.h * scale) / 2 };
  }

  #panTo(event: PointerEvent): void {
    const box = this.#cy.elements(':visible').boundingBox();
    const mapping = this.#computeMapping(box);
    const bounds = this.canvas.getBoundingClientRect();
    const modelX = box.x1 + (event.clientX - bounds.left - mapping.offsetX) / mapping.scale;
    const modelY = box.y1 + (event.clientY - bounds.top - mapping.offsetY) / mapping.scale;
    const zoom = this.#cy.zoom();

    this.#cy.pan({ x: this.#cy.width() / 2 - modelX * zoom, y: this.#cy.height() / 2 - modelY * zoom });
  }
}
