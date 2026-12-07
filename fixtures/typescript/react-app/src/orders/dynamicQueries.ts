import { gql, useMutation } from '@apollo/client';

const LINE_FIELDS = gql`
  fragment LineFields on OrderLine {
    id
  }
`;

const ORDER_KINDS: Record<string, { typeName: string }> = {
  retail: { typeName: 'RetailOrder' },
  wholesale: { typeName: 'WholesaleOrder' },
};

export const createOrderMutation = (kind: string) => gql`
  ${LINE_FIELDS}
  mutation createOrder($input: ${`Create${ORDER_KINDS[kind].typeName}Input!`}) {
    order: create${ORDER_KINDS[kind].typeName}(input: $input) {
      lines {
        ...LineFields
      }
    }
  }
`;

export const mutateDocument = (mutationName: string) => gql`
  mutation ${mutationName}($input: ID!) {
    ${mutationName}(input: $input) {
      id
    }
  }
`;

export function useArchive() {
  return useMutation(mutateDocument('archiveOrder'));
}

const ADD_NOTE_MUTATION_NAME = 'addOrderNote';
const UPDATE_NOTE_MUTATION_NAME = 'updateOrderNote';

const pickNoteMutationName = (isUpdate: boolean) => (isUpdate ? UPDATE_NOTE_MUTATION_NAME : ADD_NOTE_MUTATION_NAME);

export function useNoteSaver(noteId?: string) {
  const isUpdate = Boolean(noteId);
  const mutationName = pickNoteMutationName(isUpdate);

  return useMutation(mutateDocument(mutationName));
}
