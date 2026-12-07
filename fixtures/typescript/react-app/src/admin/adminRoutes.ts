import { AuditPage } from './AuditPage';
import { DailyReport } from './DailyReport';
import { UsersPage } from './UsersPage';

export const adminRoutes = [
  { key: 'users', path: 'users', component: UsersPage },
  { key: 'audit', path: 'audit', component: AuditPage, exact: true },
  { key: 'reports', path: 'reports', subRoutes: [{ key: 'daily', path: 'reports/daily', component: DailyReport }] },
];
