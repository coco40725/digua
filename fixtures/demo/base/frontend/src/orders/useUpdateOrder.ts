import { useMutation } from '@apollo/client';
import { UPDATE_ORDER } from './queries';

/**
 * 送出 `UpdateOrder` mutation 的 hook。
 * @returns Apollo 的 mutate 函式和狀態
 */
export function useUpdateOrder() {
  return useMutation(UPDATE_ORDER);
}
