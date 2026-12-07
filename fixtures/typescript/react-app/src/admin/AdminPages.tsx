import { Route, Routes } from 'react-router-dom';
import { adminRoutes } from './adminRoutes';

export function AdminPages() {
  return (
    <Routes>
      {adminRoutes.map(({ key, component: PageComponent, subRoutes = [], path, exact = false }) => {
        if (subRoutes.length !== 0) {
          return subRoutes.map(({ key: subKey, path: subPath, component: SubPageComponent }) => (
            <Route key={subKey} path={`${subPath}/*`} element={<SubPageComponent />} />
          ));
        }

        return <Route key={key} path={exact ? path : `${path}/*`} element={<PageComponent />} />;
      })}
    </Routes>
  );
}
