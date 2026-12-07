import { useQuery } from '@apollo/client';
import { gql } from '@apollo/client';

const CUSTOMER = gql`
  query Customer {
    customer {
      id
    }
  }
`;

/** 顧客資料頁，顯示顧客編號。 */
export function CustomerPage() {
  const { data } = useQuery(CUSTOMER);

  return <h1>{data?.customer.id}</h1>;
}
