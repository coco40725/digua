export function searchOrders(archived: boolean) {
  let url = '/api/orders';

  if (archived) {
    url += '/archived';
  }

  return fetch(url);
}

export function loadEither(useLegacy: boolean) {
  return fetch(useLegacy ? '/api/legacy/orders' : '/api/v2/orders');
}

export function patchProfile() {
  const { id, ...options } = { id: 1, method: 'PATCH' };

  return fetch(`/api/profile/${id}`, options);
}

const createUrl = ({ baseUrl, query = {} }: { baseUrl: string; query?: Record<string, string> }) => {
  const queryString = Object.entries(query).map(([key, value]) => `${key}=${value}`).join('&');

  return `${baseUrl}${queryString ? `?${queryString}` : ''}`;
};

export function loadPreview(query: Record<string, string>) {
  const url = createUrl({ baseUrl: '/api/preview', query });

  return fetch(url);
}
