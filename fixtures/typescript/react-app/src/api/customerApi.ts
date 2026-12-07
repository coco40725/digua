import { apiRequest, get, getJson, request } from './request';

export function createCustomer() {
  return request('/customers', { method: 'POST' });
}

export function loadStatsSummary() {
  return get('/stats');
}

export function saveCustomer(id: string) {
  return apiRequest('/customers/' + id, { method: 'PUT' });
}

export function loadHealth() {
  return getJson('health');
}
