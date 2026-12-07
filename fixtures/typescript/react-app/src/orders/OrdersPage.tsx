import { OrderTable } from '@/components/OrderTable';
import { useOrders } from './useOrders';

export function OrdersPage() {
  const { data } = useOrders();

  return <OrderTable orders={data?.orders ?? []} />;
}
