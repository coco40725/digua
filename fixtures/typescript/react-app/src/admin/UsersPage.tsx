import { Route, Routes } from 'react-router-dom';
import { UserDetail } from './UserDetail';
import { UserList } from './UserList';

export function UsersPage() {
  return (
    <Routes>
      <Route index element={<UserList />} />
      <Route path=":id" element={<UserDetail />} />
    </Routes>
  );
}
