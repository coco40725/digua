import axios from 'axios';

export function saveOrder(id: number, total: number) {
  return axios.put(`/api/orders/${id}`, { total });
}
