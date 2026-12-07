import { loadStripe } from '@stripe/stripe-js';
import { placeOrder } from '../api/orderApi';

/** 結帳頁：先載入 Stripe.js，再送出結帳。 */
export function CheckoutPage() {
  const stripe = loadStripe('pk_test_digua_demo');

  return <button onClick={() => stripe.then(() => placeOrder({ id: 1, total: 20 }))}>Pay</button>;
}
