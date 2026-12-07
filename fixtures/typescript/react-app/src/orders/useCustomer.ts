import { CUSTOMER_QUERY } from './customerQueries';

declare function request(query: string, variables: Record<string, unknown>): Promise<unknown>;

export function useCustomer(id: string) {
  return request(CUSTOMER_QUERY, { id });
}
