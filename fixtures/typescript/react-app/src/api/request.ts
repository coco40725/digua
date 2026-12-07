const API_ROOT = '/api';

export function request(path: string, init?: { method?: string }) {
  return fetch(`${API_ROOT}${path}`, init);
}

export const get = (url: string) => request(url);

function send(context: { path: string; method: string }) {
  return fetch(context.path, { method: context.method });
}

export function apiRequest(path: string, init: { method?: string } = {}) {
  const context = { path, method: init.method ?? 'GET' };

  return send(context);
}

export const getJson = (endpoint: string) => fetch('/api/' + endpoint);
