import { ProfilePage } from './ProfilePage';
import { SettingsLayout } from './SettingsLayout';

export const settingsRoutes = [
  {
    path: '/settings',
    element: <SettingsLayout />,
    children: [{ path: 'profile', Component: ProfilePage }],
  },
];
