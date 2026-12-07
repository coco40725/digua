import { useOrders } from './useOrders';

export function OrderList() {
  const { data } = useOrders();

  return <ul>{data?.orders.map((order: { id: number }) => <li key={order.id}>{order.id}</li>)}</ul>;
}
