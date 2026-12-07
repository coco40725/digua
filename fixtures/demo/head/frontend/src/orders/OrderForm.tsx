import * as Sentry from '@sentry/react';
import { saveOrder } from '../api/orderApi';
import { useOrder } from './useOrder';
import { useUpdateOrder } from './useUpdateOrder';

/** 編輯訂單的表單：顯示目前金額，可以用 GraphQL 或 REST 存檔，存檔失敗回報給 Sentry。 */
export function OrderForm() {
  const { data } = useOrder();
  const [updateOrder] = useUpdateOrder();

  return (
    <form>
      <span>{data?.order.total}</span>
      <button type="button" disabled={!data} onClick={() => updateOrder()}>Save</button>
      <button type="button" onClick={() => saveOrder(1, 20).catch((error: unknown) => Sentry.captureException(error))}>Quick save</button>
    </form>
  );
}
