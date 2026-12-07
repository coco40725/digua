import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AdminPages } from './admin/AdminPages';
import { Layout } from '@/components/Layout';
import { EditOrderPage } from './orders/EditOrderPage';
import { OrdersPage } from './orders/OrdersPage';

const ReportsPage = lazy(() => import('./reports/ReportsPage'));

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/orders" element={<Layout />}>
          <Route index element={<OrdersPage />} />
          <Route path=":id/edit" element={<EditOrderPage />} />
        </Route>
        <Route path="/admin/*" element={<AdminPages />} />
        <Route
          path="/reports"
          element={
            <Suspense>
              <ReportsPage />
            </Suspense>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
