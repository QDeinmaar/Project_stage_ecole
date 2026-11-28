import { Navigate, Route, Routes } from "react-router-dom";

import { homeFor, useAuth } from "./auth/AuthContext";
import { PublicOnly, RequireRole } from "./auth/guards";
import { AppLayout } from "./layouts/AppLayout";
import { AdminDashboard } from "./pages/admin/AdminDashboard";
import { InternshipDetailPage } from "./pages/admin/InternshipDetailPage";
import { InternshipsPage } from "./pages/admin/InternshipsPage";
import { PlanningPage } from "./pages/admin/PlanningPage";
import { SettingsPage } from "./pages/admin/SettingsPage";
import { StudentsPage } from "./pages/admin/StudentsPage";
import { TeachersPage } from "./pages/admin/TeachersPage";
import { ForgotPasswordPage } from "./pages/public/ForgotPasswordPage";
import { LoginPage } from "./pages/public/LoginPage";
import { RequestAccessPage } from "./pages/public/RequestAccessPage";
import { SetPasswordPage } from "./pages/public/SetPasswordPage";
import { ForbiddenPage, NotFoundPage } from "./pages/public/StatusPages";
import { MyInternshipPage } from "./pages/student/MyInternshipPage";
import { OnboardingPage } from "./pages/student/OnboardingPage";
import { StudentDashboard } from "./pages/student/StudentDashboard";
import { TeacherDashboard } from "./pages/teacher/TeacherDashboard";
import { TeacherDefensesPage } from "./pages/teacher/TeacherDefensesPage";
import { TeacherInternshipPage } from "./pages/teacher/TeacherInternshipPage";

function Home() {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return <Navigate to={user ? homeFor(user.role) : "/login"} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />
      <Route path="/request-access" element={<PublicOnly><RequestAccessPage /></PublicOnly>} />
      <Route path="/activate/:uid/:token" element={<SetPasswordPage mode="activate" />} />
      <Route path="/reset-password/:uid/:token" element={<SetPasswordPage mode="reset" />} />
      <Route path="/forbidden" element={<ForbiddenPage />} />

      <Route path="/student/onboarding" element={<RequireRole role="STUDENT"><OnboardingPage /></RequireRole>} />
      <Route element={<RequireRole role="STUDENT"><AppLayout /></RequireRole>}>
        <Route path="/student" element={<StudentDashboard />} />
        <Route path="/student/internship" element={<MyInternshipPage />} />
      </Route>

      <Route element={<RequireRole role="TEACHER"><AppLayout /></RequireRole>}>
        <Route path="/teacher" element={<TeacherDashboard />} />
        <Route path="/teacher/internships/:id" element={<TeacherInternshipPage />} />
        <Route path="/teacher/defenses" element={<TeacherDefensesPage />} />
      </Route>

      <Route element={<RequireRole role="ADMIN"><AppLayout /></RequireRole>}>
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/internships" element={<InternshipsPage />} />
        <Route path="/admin/internships/:id" element={<InternshipDetailPage />} />
        <Route path="/admin/planning" element={<PlanningPage />} />
        <Route path="/admin/students" element={<StudentsPage />} />
        <Route path="/admin/teachers" element={<TeachersPage />} />
        <Route path="/admin/settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
