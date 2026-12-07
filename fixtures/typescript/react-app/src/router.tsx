import { createBrowserRouter } from 'react-router-dom';
import { settingsRoutes } from './settings/settingsRoutes';

export const router = createBrowserRouter([...settingsRoutes]);
