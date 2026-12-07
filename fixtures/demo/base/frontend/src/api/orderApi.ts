import axios from 'axios';

/**
 * 用 REST API 更新訂單金額。
 * @param id 訂單編號
 * @param total 新的訂單金額
 * @returns axios 的回應
 */
export function saveOrder(id: number, total: number) {
  return axios.put(`/api/orders/${id}`, { total });
}

/**
 * 送出結帳。
 * @param order 要結帳的訂單
 * @returns axios 的回應
 */
export function placeOrder(order: { id: number; total: number }) {
  return axios.post('/api/checkout', order);
}
