import { saveOrder } from '../api/orderApi';

export function EditOrderPage() {
  return <button onClick={() => saveOrder(1, 20)}>Save</button>;
}
