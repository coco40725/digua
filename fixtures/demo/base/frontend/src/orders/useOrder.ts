import { useQuery } from '@apollo/client';
import { ORDER } from './queries';

/**
 * 讀取單筆訂單。
 * @returns Apollo 查詢結果，`data.order` 是訂單
 */
export function useOrder() {
  return useQuery(ORDER);
}
