import { Center, Loader } from "@mantine/core";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

import type { Role } from "../api/types";
import { homeFor, useAuth } from "./AuthContext";

export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready)
    return (
      <Center h="100vh">
        <Loader />
      </Center>
    );
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (user.role !== role) return <Navigate to="/forbidden" replace />;
  if (role === "STUDENT" && !user.student_profile?.onboarding_completed && location.pathname !== "/student/onboarding")
    return <Navigate to="/student/onboarding" replace />;
  return <>{children}</>;
}

export function PublicOnly({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (user) return <Navigate to={homeFor(user.role)} replace />;
  return <>{children}</>;
}
