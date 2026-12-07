import { useOrders } from './useOrders';

/** 列出所有訂單編號。 */
export function OrderList() {
  const { data } = useOrders();

  return <ul>{data?.orders.map((order: { id: number }) => <li key={order.id}>{order.id}</li>)}</ul>;
}
