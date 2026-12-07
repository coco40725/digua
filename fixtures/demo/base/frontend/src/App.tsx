import { Route, Routes } from 'react-router-dom';
import { CheckoutPage } from './checkout/CheckoutPage';
import { CustomerPage } from './customers/CustomerPage';
import { EditOrderPage } from './orders/EditOrderPage';
import { OrdersPage } from './orders/OrdersPage';

/** 前台的路由表：訂單列表、編輯訂單、結帳、顧客頁。 */
export function App() {
  return (
    <Routes>
      <Route path="/orders" element={<OrdersPage />} />
      <Route path="/orders/:id/edit" element={<EditOrderPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
      <Route path="/customers/:id" element={<CustomerPage />} />
    </Routes>
  );
}
