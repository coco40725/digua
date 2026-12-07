import { gql } from '@apollo/client';

/** 訂單列表的查詢。 */
export const ORDERS = gql`
  query Orders {
    orders {
      id
      total
    }
  }
`;

/** 單筆訂單的查詢。 */
export const ORDER = gql`
  query Order {
    order {
      id
      total
    }
  }
`;

/** 更新訂單金額。 */
export const UPDATE_ORDER = gql`
  mutation UpdateOrder {
    updateOrder {
      id
    }
  }
`;
