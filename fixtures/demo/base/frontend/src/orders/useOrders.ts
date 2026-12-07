import { useQuery } from '@apollo/client';
import { ORDERS } from './queries';

/**
 * 讀取訂單列表。
 * @returns Apollo 查詢結果，`data.orders` 是訂單陣列
 */
export function useOrders() {
  return useQuery(ORDERS);
}
