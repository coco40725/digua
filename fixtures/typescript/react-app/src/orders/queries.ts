import { gql } from '@apollo/client';

export const ORDERS = gql`
  query Orders {
    orders {
      id
    }
    customer: currentCustomer {
      name
    }
    __type(name: "Order") {
      name
    }
  }
`;

export const SAVE_ORDER = gql`
  mutation SaveOrder($id: ID!) {
    saveOrder(id: $id) {
      id
    }
  }
`;
