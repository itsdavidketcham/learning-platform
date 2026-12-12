import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthProvider";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Subjects from "./pages/Subjects";
import SubjectPage from "./pages/SubjectPage";
import TopicPage from "./pages/TopicPage";
import PastPapers from "./pages/PastPapers";
import AuthPage from "./pages/AuthPage";
import Dashboard from "./pages/Dashboard";
import NotFound from "./pages/NotFound";

function ProtectedDashboard() {
  const { loading, session } = useAuth();
  if (loading) return <p role="status" className="py-12 text-center text-slate-600">Checking your account...</p>;
  return session ? <Dashboard /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<AuthPage mode="login" />} />
        <Route path="register" element={<AuthPage mode="register" />} />
        <Route path="dashboard" element={<ProtectedDashboard />} />
        <Route path="subjects" element={<Subjects />} />
        <Route path="subjects/:subject/:grade" element={<SubjectPage />} />
        <Route path="subjects/:subject/:grade/:topic" element={<TopicPage />} />
        <Route path="past-papers" element={<PastPapers />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
