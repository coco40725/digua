export function hasSelectedText(): boolean {
  return (window.getSelection()?.toString() ?? '').trim() !== '';
}
