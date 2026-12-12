import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthProvider";
import Layout from "./components/Layout";
import RoleRoute from "./components/RoleRoute";
import Home from "./pages/Home";
import Subjects from "./pages/Subjects";
import SubjectPage from "./pages/SubjectPage";
import TopicPage from "./pages/TopicPage";
import NotFound from "./pages/NotFound";

const PastPapers = lazy(() => import("./pages/PastPapers"));
const StudyResources = lazy(() => import("./pages/StudyResources"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const FocusMode = lazy(() => import("./pages/FocusMode"));
const DailyJournal = lazy(() => import("./pages/DailyJournal"));
const AcademicSupport = lazy(() => import("./pages/AcademicSupport"));
const PracticeAssessment = lazy(() => import("./pages/PracticeAssessment"));
const CustomQuizPage = lazy(() => import("./pages/CustomQuizPage"));
const SecurityPage = lazy(() => import("./pages/SecurityPage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const HelpSupport = lazy(() => import("./pages/HelpSupport"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const TutorDashboard = lazy(() => import("./pages/TutorDashboard"));

function ProtectedDashboard() {
  const { loading, session } = useAuth();
  if (loading) return <p role="status" className="py-12 text-center text-slate-600">Checking your account...</p>;
  return session ? <Dashboard /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Suspense fallback={<p role="status" className="py-12 text-center text-slate-600">Loading page...</p>}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="login" element={<AuthPage mode="login" />} />
          <Route path="register" element={<AuthPage mode="register" />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="dashboard" element={<ProtectedDashboard />} />
          <Route path="focus" element={<FocusMode />} />
          <Route path="journal" element={<DailyJournal />} />
          <Route path="academic-support" element={<AcademicSupport />} />
          <Route path="assessments" element={<PracticeAssessment />} />
          <Route path="assessments/custom/:quizId" element={<CustomQuizPage />} />
          <Route path="security" element={<SecurityPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="onboarding/avatar" element={<ProfilePage onboarding />} />
          <Route path="admin" element={<RoleRoute role="admin"><AdminDashboard /></RoleRoute>} />
          <Route path="tutor" element={<RoleRoute role="tutor"><TutorDashboard /></RoleRoute>} />
          <Route path="help" element={<HelpSupport />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="subjects" element={<Subjects />} />
          <Route path="subjects/:subject/:grade" element={<SubjectPage />} />
          <Route path="subjects/:subject/:grade/:topic" element={<TopicPage />} />
          <Route path="past-papers" element={<PastPapers />} />
          <Route path="study-resources" element={<StudyResources />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
