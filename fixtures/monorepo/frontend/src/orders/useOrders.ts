import { useQuery } from '@apollo/client';
import { ORDERS } from './queries';

export function useOrders() {
  return useQuery(ORDERS);
}
