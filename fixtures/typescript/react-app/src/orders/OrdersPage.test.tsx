import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { OrdersPage } from './OrdersPage';

export function renderOrdersPage() {
  return (
    <MemoryRouter>
      <Routes>
        <Route path="/test-only" element={<OrdersPage />} />
      </Routes>
    </MemoryRouter>
  );
}
