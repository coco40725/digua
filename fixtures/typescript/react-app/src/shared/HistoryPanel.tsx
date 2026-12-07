import { Route, Routes } from 'react-router-dom';
import { HistoryList } from './HistoryList';

export function HistoryPanel() {
  return (
    <Routes>
      <Route path="history" element={<HistoryList />} />
    </Routes>
  );
}
