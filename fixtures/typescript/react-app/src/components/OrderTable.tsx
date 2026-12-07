import { memo } from 'react';
import { formatOrder } from '../orders/formatOrder';

export const OrderTable = memo(function OrderTable({ orders }: { orders: { id: string }[] }) {
  return <ul>{orders.map(formatOrder)}</ul>;
});
