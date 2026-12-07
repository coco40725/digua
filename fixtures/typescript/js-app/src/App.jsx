import { Route, Routes } from 'react-router-dom';
import { Dashboard } from './Dashboard';

export function App() {
  return (
    <Routes>
      <Route path="/dashboard" element={<Dashboard />} />
    </Routes>
  );
}
