import { Route, Routes } from 'react-router-dom';
import { EditOrderPage } from './orders/EditOrderPage';
import { OrdersPage } from './orders/OrdersPage';

export function App() {
  return (
    <Routes>
      <Route path="/orders" element={<OrdersPage />} />
      <Route path="/orders/:id/edit" element={<EditOrderPage />} />
    </Routes>
  );
}
