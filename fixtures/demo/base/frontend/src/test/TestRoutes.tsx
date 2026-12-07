import { Route, Routes } from 'react-router-dom';
import { EditOrderPage } from '../orders/EditOrderPage';

export function TestRoutes() {
  return (
    <Routes>
      <Route path="*" element={<EditOrderPage />} />
    </Routes>
  );
}
