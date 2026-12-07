import { useMutation } from '@apollo/client';
import { orderApi } from '../api/orderApi';
import { archive } from '../api/missing';
import { SAVE_ORDER } from './queries';

export const EditOrderPage = () => {
  const [saveOrder] = useMutation(SAVE_ORDER);
  const save = () => orderApi.update('1', {});

  archive();

  return <button onClick={save}>Save</button>;
};
