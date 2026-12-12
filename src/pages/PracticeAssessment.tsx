import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { PRACTICE_ASSESSMENTS, type PracticeSubjectSlug } from "../data/practiceAssessments";
import { supabase } from "../lib/supabase";
import { hasQueuedAssessmentAttempt, OFFLINE_QUEUE_CHANGE, queueAssessmentAttempt } from "../lib/offlineQueue";

interface SavedAttempt {
  id: string;
  score: number;
  question_count: number;
  completed_at: string;
}

interface PublishedQuiz {
  quiz_id: string;
  subject_slug: PracticeSubjectSlug;
  grade: number;
  title: string;
  description: string;
}

function isPublishedQuiz(value: unknown): value is PublishedQuiz {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.quiz_id === "string" &&
    (row.subject_slug === "mathematics" || row.subject_slug === "life-sciences") &&
    typeof row.grade === "number" &&
    (row.grade === 10 || row.grade === 11 || row.grade === 12) &&
    typeof row.title === "string" &&
    typeof row.description === "string";
}

function isSavedAttempt(value: unknown): value is SavedAttempt {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" &&
    typeof row.score === "number" &&
    Number.isInteger(row.score) &&
    typeof row.question_count === "number" &&
    Number.isInteger(row.question_count) &&
    typeof row.completed_at === "string";
}

function errorMessage(cause: unknown) {
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string") {
    return cause.message;
  }
  return "An unexpected error occurred.";
}

export default function PracticeAssessment() {
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const [subject, setSubject] = useState<PracticeSubjectSlug>("mathematics");
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [attempt, setAttempt] = useState<SavedAttempt | null>(null);
  const [attemptQueued, setAttemptQueued] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [publishedQuizzes, setPublishedQuizzes] = useState<PublishedQuiz[]>([]);
  const [quizListError, setQuizListError] = useState("");
  const [quizzesLoading, setQuizzesLoading] = useState(true);

  const assessment = PRACTICE_ASSESSMENTS[subject];

  useEffect(() => {
    let active = true;
    async function loadPublishedQuizzes() {
      if (!userId || !supabase) {
        setQuizzesLoading(false);
        return;
      }
      try {
        const { data, error: resultError } = await supabase.rpc("list_published_quizzes");
        if (resultError) throw resultError;
        const rows = Array.isArray(data) ? data.filter(isPublishedQuiz) : [];
        if (!Array.isArray(data) || rows.length !== data.length) {
          throw new Error("Published quiz data returned an invalid shape.");
        }
        if (active) setPublishedQuizzes(rows);
      } catch (cause) {
        if (active) setQuizListError(`Published quizzes could not be loaded: ${errorMessage(cause)}`);
      } finally {
        if (active) setQuizzesLoading(false);
      }
    }
    void loadPublishedQuizzes();
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if (!userId || !attempt || !attemptQueued) return;
    let active = true;
    const updateQueuedStatus = async () => {
      try {
        const queued = await hasQueuedAssessmentAttempt(userId, attempt.id);
        if (active) setAttemptQueued(queued);
      } catch (cause) {
        if (active) setError(`The saved result status could not be checked: ${errorMessage(cause)}`);
      }
    };
    window.addEventListener(OFFLINE_QUEUE_CHANGE, updateQueuedStatus);
    void updateQueuedStatus();
    return () => {
      active = false;
      window.removeEventListener(OFFLINE_QUEUE_CHANGE, updateQueuedStatus);
    };
  }, [attempt, attemptQueued, userId]);

  function chooseSubject(nextSubject: PracticeSubjectSlug) {
    setSubject(nextSubject);
    setAnswers({});
    setAttempt(null);
    setAttemptQueued(false);
    setError("");
  }

  async function submitAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!supabase || !userId) {
      setError("Your assessment could not be saved because your account is unavailable.");
      return;
    }
    if (Object.keys(answers).length !== assessment.questions.length) {
      setError("Answer every question before submitting.");
      return;
    }

    const score = assessment.questions.reduce(
      (total, question, index) => total + (answers[index] === question.answerIndex ? 1 : 0),
      0,
    );
    const payload = {
      id: crypto.randomUUID(),
      user_id: userId,
      subject_slug: subject,
      assessment_slug: `${subject}-quick-check`,
      score,
      question_count: assessment.questions.length,
      completed_at: new Date().toISOString(),
    };
    setSaving(true);
    try {
      if (!navigator.onLine) {
        await queueAssessmentAttempt(payload);
        setAttempt(payload);
        setAttemptQueued(true);
        return;
      }
      const { data, error: insertError } = await supabase.from("assessment_attempts")
        .insert(payload)
        .select("id, score, question_count, completed_at")
        .single();
      if (insertError) throw insertError;
      if (!isSavedAttempt(data)) throw new Error("The saved assessment result was invalid.");
      setAttempt(data);
      setAttemptQueued(false);
    } catch (cause) {
      if (!navigator.onLine) {
        try {
          await queueAssessmentAttempt(payload);
          setAttempt(payload);
          setAttemptQueued(true);
        } catch (queueCause) {
          setError(`Your answers were checked, but the result could not be saved online or on this device: ${errorMessage(queueCause)}`);
        }
      } else {
        setError(`Your answers were checked, but the result was not saved: ${errorMessage(cause)}`);
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p role="status" className="py-12 text-center text-slate-600">Loading your account...</p>;
  }
  if (!session) return <Navigate to="/login" replace />;

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <header className="relative isolate overflow-hidden rounded-3xl bg-ink px-6 py-8 text-white sm:px-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-20 -z-10 h-64 w-64 rounded-full bg-teal-400/20 blur-3xl" />
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Practice centre</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Quick knowledge check</h1>
        <p className="mt-3 max-w-2xl text-slate-200">
          Short original practice questions with explanations. These starter quizzes are not official or CAPS-verified assessments.
        </p>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Choose assessment subject">
        {(["mathematics", "life-sciences"] as const).map((slug) => (
          <button key={slug} type="button" aria-pressed={subject === slug}
            onClick={() => chooseSubject(slug)}
            className={`rounded-full px-4 py-2 font-semibold transition ${subject === slug ? "bg-ink text-white" : "border border-slate-300 bg-white hover:border-teal hover:text-teal"}`}>
            {slug === "mathematics" ? "Mathematics" : "Life Sciences"}
          </button>
        ))}
      </div>

      <form onSubmit={submitAssessment} className="space-y-5">
        {assessment.questions.map((question, questionIndex) => (
          <fieldset key={`${subject}-${questionIndex}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <legend className="max-w-full px-1 text-lg font-bold">
              <span className="mr-2 text-teal">0{questionIndex + 1}</span>{question.prompt}
            </legend>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {question.options.map((option, optionIndex) => (
                <label key={option} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${answers[questionIndex] === optionIndex ? "border-teal bg-teal-50" : "border-slate-200 hover:border-teal"}`}>
                  <input
                    type="radio"
                    name={`question-${questionIndex}`}
                    value={optionIndex}
                    checked={answers[questionIndex] === optionIndex}
                    disabled={Boolean(attempt)}
                    onChange={() => {
                      setAnswers((current) => ({ ...current, [questionIndex]: optionIndex }));
                    }}
                    className="accent-teal"
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
            {attempt && (
              <p className={`mt-3 rounded-lg p-3 text-sm ${answers[questionIndex] === question.answerIndex ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-950"}`}>
                {answers[questionIndex] === question.answerIndex ? "Correct. " : `Answer: ${question.options[question.answerIndex]}. `}
                {question.explanation}
              </p>
            )}
          </fieldset>
        ))}

        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving || Boolean(attempt)}
            className="rounded-xl bg-ink px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? "Saving result..." : attempt ? "Assessment completed" : "Check my answers"}
          </button>
          {attempt && (
            <button type="button" onClick={() => { setAnswers({}); setAttempt(null); setError(""); }}
              className="rounded-xl border border-slate-300 px-5 py-3 font-semibold hover:bg-slate-50">
              Try again
            </button>
          )}
          <Link to="/dashboard" className="rounded-xl border border-slate-300 px-5 py-3 font-semibold hover:bg-slate-50">Dashboard</Link>
        </div>
      </form>

      {attempt && (
        <section role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
          <p className="text-sm font-bold uppercase tracking-wide">{attemptQueued ? "Result saved on this device" : "Result saved"}</p>
          <p className="mt-1 text-2xl font-extrabold">{attempt.score} / {attempt.question_count} correct</p>
          <p className="mt-1 text-sm">
            {attemptQueued
              ? "It will appear on your dashboard after it syncs when you reconnect."
              : "Your recent result is now available from your dashboard."}
          </p>
        </section>
      )}

      <section aria-labelledby="published-quizzes-heading" className="space-y-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-teal">More practice</p>
          <h2 id="published-quizzes-heading" className="text-2xl font-extrabold">Quizzes from your tutors</h2>
        </div>
        {quizzesLoading && <p role="status" className="text-sm text-slate-600">Loading published quizzes...</p>}
        {quizListError && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{quizListError}</p>}
        {!quizzesLoading && !quizListError && publishedQuizzes.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">No tutor-created quizzes are published yet.</p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {publishedQuizzes.map((quiz) => (
            <article key={quiz.quiz_id} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-semibold text-teal">
                {quiz.subject_slug === "mathematics" ? "Mathematics" : "Life Sciences"} · Grade {quiz.grade}
              </p>
              <h3 className="mt-1 text-lg font-bold">{quiz.title}</h3>
              {quiz.description && <p className="mt-1 text-sm text-slate-600">{quiz.description}</p>}
              <Link to={`/assessments/custom/${quiz.quiz_id}`} className="mt-3 inline-flex rounded-lg bg-ink px-4 py-2 font-semibold text-white">
                Start quiz
              </Link>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
