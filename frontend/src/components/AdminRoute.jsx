import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';

const AdminRoute = () => {
  const { userInfo } = useSelector((state) => state.auth);
  const { pathname } = useLocation();
  if (!userInfo)
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(pathname)}`}
        replace
      />
    );
  return userInfo.isAdmin ? <Outlet /> : <Navigate to='/' replace />;
};
export default AdminRoute;
