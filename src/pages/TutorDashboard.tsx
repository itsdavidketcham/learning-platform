import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import QuizManager from "../components/QuizManager";
import { SUBJECTS, type Subject } from "../data/curriculum";
import { getMessage } from "../lib/profiles";
import { supabase } from "../lib/supabase";

interface TutorSubjectPermission {
  subject_slug: string;
  can_manage_content: boolean;
  can_create_quizzes: boolean;
  can_view_performance: boolean;
}

interface TutorPerformance {
  subject_slug: string;
  attempt_count: number;
  total_score: number;
  total_questions: number;
  latest_attempt_at: string | null;
}

function isTutorPerformance(value: unknown): value is TutorPerformance {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.subject_slug === "string" &&
    typeof row.attempt_count === "number" &&
    typeof row.total_score === "number" &&
    typeof row.total_questions === "number" &&
    (row.latest_attempt_at === null || typeof row.latest_attempt_at === "string");
}

function isTutorSubjectPermission(value: unknown): value is TutorSubjectPermission {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.subject_slug === "string" &&
    SUBJECTS.some((subject) => subject.slug === row.subject_slug) &&
    typeof row.can_manage_content === "boolean" &&
    typeof row.can_create_quizzes === "boolean" &&
    typeof row.can_view_performance === "boolean";
}

export default function TutorDashboard() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [assignments, setAssignments] = useState<TutorSubjectPermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [performance, setPerformance] = useState<TutorPerformance[]>([]);
  const [performanceError, setPerformanceError] = useState("");
  const [performanceLoading, setPerformanceLoading] = useState(false);

  const quizSubjects = useMemo(() => assignments
    .filter((assignment) => assignment.can_create_quizzes)
    .map((assignment) => SUBJECTS.find((subject) => subject.slug === assignment.subject_slug))
    .filter((subject): subject is Subject => subject !== undefined), [assignments]);

  useEffect(() => {
    if (!userId || !supabase) {
      setLoading(false);
      setError("Tutor assignments are unavailable because Supabase is not configured.");
      return;
    }

    let active = true;
    const client = supabase;
    async function loadAssignments() {
      let requestedPerformance = false;
      setLoading(true);
      setError("");
      try {
        const { data, error: resultError } = await client
          .from("tutor_subject_permissions")
          .select("subject_slug, can_manage_content, can_create_quizzes, can_view_performance")
          .eq("tutor_id", userId)
          .order("subject_slug");
        if (resultError) throw resultError;
        const rows = Array.isArray(data) ? data.filter(isTutorSubjectPermission) : [];
        if (!Array.isArray(data) || rows.length !== data.length) {
          throw new Error("Tutor assignment data returned an invalid shape.");
        }
        const performanceSubjects = rows
          .filter((assignment) => assignment.can_view_performance)
          .map((assignment) => assignment.subject_slug);
        requestedPerformance = performanceSubjects.length > 0;
        if (active) {
          setAssignments(rows);
          setPerformanceLoading(performanceSubjects.length > 0);
          setPerformanceError("");
        }
        if (performanceSubjects.length > 0) {
          const { data: performanceData, error: performanceQueryError } = await client.rpc("tutor_get_performance_summary");
          if (performanceQueryError) throw performanceQueryError;
          const summaries = Array.isArray(performanceData) ? performanceData.filter(isTutorPerformance) : [];
          if (!Array.isArray(performanceData) || summaries.length !== performanceData.length) {
            throw new Error("Learner performance data returned an invalid shape.");
          }
          if (active) setPerformance(summaries);
        } else if (active) {
          setPerformance([]);
        }
      } catch (cause) {
        if (active) {
          if (requestedPerformance) {
            setPerformanceError(getMessage(cause));
          } else {
            setError(getMessage(cause));
          }
        }
      } finally {
        if (active) {
          setPerformanceLoading(false);
          setLoading(false);
        }
      }
    }
    void loadAssignments();
    return () => { active = false; };
  }, [userId]);

  return (
    <div className="space-y-7">
      <header className="rounded-3xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Tutor workspace</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Tutor Dashboard</h1>
        <p className="mt-3 max-w-2xl text-slate-200">Your subjects and tools are limited to permissions assigned by a Lumo Learn administrator.</p>
        <Link to="/academic-support" className="mt-5 inline-flex rounded-lg bg-white px-4 py-2.5 font-semibold text-ink">
          Open learner questions
        </Link>
      </header>

      {loading && <p role="status" className="text-slate-600">Loading assigned subjects...</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {!loading && !error && assignments.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-slate-600">
          No subjects have been assigned yet. Contact an administrator to request access.
        </p>
      )}
      <section aria-label="Assigned subjects" className="grid gap-4 sm:grid-cols-2">
        {assignments.map((assignment) => {
          const subject = SUBJECTS.find((item) => item.slug === assignment.subject_slug);
          if (!subject) return null;
          return (
            <article key={assignment.subject_slug} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm font-bold uppercase tracking-wide text-teal">Assigned subject</p>
              <h2 className="mt-1 text-xl font-extrabold">{subject.name}</h2>
              <Link to="/subjects" className="mt-3 inline-block font-semibold underline">Browse subject resources</Link>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                <li>{assignment.can_manage_content ? "Can manage authorised materials" : "Material management not enabled"}</li>
                <li>{assignment.can_create_quizzes ? "Quiz authoring permission assigned" : "Quiz authoring not enabled"}</li>
                <li>{assignment.can_view_performance ? "Learner performance access assigned" : "Learner performance access not enabled"}</li>
              </ul>
              {assignment.can_manage_content && (
                <Link to="/past-papers" className="mt-4 inline-flex rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">
                  Manage authorised past papers
                </Link>
              )}
            </article>
          );
        })}
      </section>
      {assignments.some((assignment) => assignment.can_view_performance) && (
        <section aria-labelledby="tutor-performance-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <p className="text-sm font-bold uppercase tracking-wide text-teal">Authorised learner insights</p>
          <h2 id="tutor-performance-heading" className="mt-1 text-2xl font-extrabold">Quiz performance</h2>
          {performanceLoading && <p role="status" className="mt-3 text-sm text-slate-600">Loading permitted performance data...</p>}
          {performanceError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{performanceError}</p>}
          {!performanceLoading && !performanceError && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {assignments.filter((assignment) => assignment.can_view_performance).map((assignment) => {
                const summary = performance.find((item) => item.subject_slug === assignment.subject_slug);
                const average = summary && summary.total_questions > 0
                  ? Math.round((summary.total_score / summary.total_questions) * 100)
                  : null;
                const subject = SUBJECTS.find((item) => item.slug === assignment.subject_slug);
                return (
                  <article key={assignment.subject_slug} className="rounded-xl border border-slate-200 p-4">
                    <h3 className="font-bold">{subject?.name ?? assignment.subject_slug}</h3>
                    <p className="mt-2 text-sm text-slate-600">{summary?.attempt_count ?? 0} recorded quiz attempts</p>
                    <p className="mt-1 text-2xl font-extrabold">{average === null ? "—" : `${average}%`}</p>
                    <p className="text-xs text-slate-500">{average === null ? "No learner attempts yet" : "Weighted average score across attempts"}</p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
      <QuizManager allowedSubjects={quizSubjects} />
    </div>
  );
}
