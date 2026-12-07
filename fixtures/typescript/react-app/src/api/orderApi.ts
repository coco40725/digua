import axios from 'axios';

const API_BASE = 'https://shop.example.com/api';
const client = axios.create({ baseURL: '/api' });

export const orderApi = {
  update: (id: string, body: unknown) => client.put(`/orders/${id}`, body),
  list() {
    return fetch(`${API_BASE}/orders?all=1`);
  },
  create: (body: unknown) => axios.post('/orders', body),
  remove(url: string) {
    return fetch(url, { method: 'DELETE' });
  },
  ping() {
    return fetch(window.location.href);
  },
};

export function deleteOrder() {
  return orderApi.remove('/api/orders/7');
}
