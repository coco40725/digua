export function loadStats() {
  return fetch('/api/stats', { method: 'post' });
}
