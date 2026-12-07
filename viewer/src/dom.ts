export function createElement<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className: string, text?: string): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);

  if (className.length > 0) {
    element.className = className;
  }

  if (text !== undefined) {
    element.textContent = text;
  }

  return element;
}

export function createButton(text: string, onClick: () => void, className = 'tool-button'): HTMLButtonElement {
  const button = createElement('button', className, text);

  button.type = 'button';
  button.addEventListener('click', onClick);

  return button;
}
