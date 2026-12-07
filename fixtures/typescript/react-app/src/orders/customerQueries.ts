const CUSTOMER_FIELDS = `fragment CustomerFields on Customer { name }`;

export const CUSTOMER_QUERY = `${CUSTOMER_FIELDS}
query Customer($id: ID!) {
  customer(id: $id) {
    ...CustomerFields
  }
}`;

export const HELP_TEXT = 'query results are cached for a minute';
