import { Navigate, Outlet } from "react-router-dom";
import { getSession, homePathFor } from "../auth/api";

export default function ProtectedRoute({ role, children }) {
  const session = getSession();

  if (!session.isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  if (role && session.role !== role) {
    return <Navigate to={homePathFor(session.role)} replace />;
  }

  return children ?? <Outlet />;
}

export function PublicOnlyRoute({ children }) {
  const session = getSession();

  if (session.isAuthenticated) {
    return <Navigate to={homePathFor(session.role)} replace />;
  }

  return children;
}