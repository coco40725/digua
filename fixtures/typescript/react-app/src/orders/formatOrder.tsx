export function formatOrder(order: { id: string }) {
  return <li key={order.id}>{order.id}</li>;
}
