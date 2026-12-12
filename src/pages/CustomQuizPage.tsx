import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { getMessage } from "../lib/profiles";
import { supabase } from "../lib/supabase";

interface QuizQuestion {
  prompt: string;
  options: string[];
}

interface CustomQuiz {
  quiz_id: string;
  subject_slug: string;
  grade: number;
  title: string;
  description: string;
  questions: QuizQuestion[];
}

interface QuizReview {
  correct: boolean;
  correct_answer: number;
  explanation: string;
}

interface QuizResult {
  attempt_id: string;
  score: number;
  question_count: number;
  review: QuizReview[];
}

function isCustomQuiz(value: unknown): value is CustomQuiz {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.quiz_id === "string" &&
    typeof row.subject_slug === "string" &&
    typeof row.grade === "number" &&
    typeof row.title === "string" &&
    typeof row.description === "string" &&
    Array.isArray(row.questions) &&
    row.questions.length > 0 &&
    row.questions.every((item) => {
      if (!item || typeof item !== "object") return false;
      const question = item as Record<string, unknown>;
      return typeof question.prompt === "string" &&
        Array.isArray(question.options) &&
        question.options.length >= 2 &&
        question.options.every((option) => typeof option === "string");
    });
}

function isQuizResult(value: unknown): value is QuizResult {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.attempt_id === "string" &&
    typeof row.score === "number" &&
    Number.isInteger(row.score) &&
    typeof row.question_count === "number" &&
    Number.isInteger(row.question_count) &&
    Array.isArray(row.review) &&
    row.review.length === row.question_count &&
    row.review.every((item) => {
      if (!item || typeof item !== "object") return false;
      const review = item as Record<string, unknown>;
      return typeof review.correct === "boolean" &&
        typeof review.correct_answer === "number" &&
        Number.isInteger(review.correct_answer) &&
        typeof review.explanation === "string";
    });
}

export default function CustomQuizPage() {
  const { quizId } = useParams();
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user.id;
  const [quiz, setQuiz] = useState<CustomQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadQuiz() {
      if (!userId || !quizId || !supabase) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const { data, error: resultError } = await supabase.rpc("get_published_quiz", { p_quiz_id: quizId });
        if (resultError) throw resultError;
        const row = Array.isArray(data) ? data[0] : null;
        if (!isCustomQuiz(row)) throw new Error("This quiz is unavailable or is no longer published.");
        if (active) setQuiz(row);
      } catch (cause) {
        if (active) setError(`Quiz could not be loaded: ${getMessage(cause)}`);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadQuiz();
    return () => { active = false; };
  }, [quizId, userId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quiz || !supabase) return;
    if (Object.keys(answers).length !== quiz.questions.length) {
      setError("Answer every question before submitting.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const submission = quiz.questions.map((_, index) => answers[index]);
      const { data, error: submitError } = await supabase.rpc("submit_custom_quiz_attempt", {
        p_quiz_id: quiz.quiz_id,
        p_answers: submission,
      });
      if (submitError) throw submitError;
      const row = Array.isArray(data) ? data[0] : null;
      if (!isQuizResult(row)) throw new Error("The quiz result returned an invalid shape.");
      setResult(row);
    } catch (cause) {
      setError(`Your result could not be saved: ${getMessage(cause)}`);
    } finally {
      setSaving(false);
    }
  }

  if (authLoading) return <p role="status" className="py-12 text-center text-slate-600">Checking your account...</p>;
  if (!session) return <Navigate to="/login" replace />;
  if (loading) return <p role="status" className="py-12 text-center text-slate-600">Loading quiz...</p>;
  if (!quiz) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error || "This quiz is unavailable."}</p>
        <Link to="/assessments" className="font-semibold underline">Back to practice centre</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="rounded-3xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-wide text-teal-200">
          {quiz.subject_slug === "mathematics" ? "Mathematics" : "Life Sciences"} · Grade {quiz.grade}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold">{quiz.title}</h1>
        {quiz.description && <p className="mt-2 max-w-2xl text-slate-200">{quiz.description}</p>}
      </header>

      <form onSubmit={submit} className="space-y-4">
        {quiz.questions.map((question, questionIndex) => (
          <fieldset key={questionIndex} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <legend className="max-w-full px-1 text-lg font-bold">
              <span className="mr-2 text-teal">{questionIndex + 1}.</span>{question.prompt}
            </legend>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {question.options.map((option, optionIndex) => {
                const review = result?.review[questionIndex];
                const isCorrectAnswer = review?.correct_answer === optionIndex;
                const selectedAnswer = answers[questionIndex] === optionIndex;
                return (
                  <label key={optionIndex} className={`flex items-center gap-3 rounded-xl border p-3 ${
                    isCorrectAnswer ? "border-emerald-500 bg-emerald-50" :
                      selectedAnswer && review ? "border-red-300 bg-red-50" :
                        selectedAnswer ? "border-teal bg-teal-50" : "border-slate-200"
                  }`}>
                    <input type="radio" name={`question-${questionIndex}`} value={optionIndex}
                      checked={selectedAnswer} disabled={Boolean(result)}
                      onChange={() => setAnswers((current) => ({ ...current, [questionIndex]: optionIndex }))}
                      className="accent-teal" />
                    <span>{option}</span>
                  </label>
                );
              })}
            </div>
            {result && (
              <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                {result.review[questionIndex].explanation}
              </p>
            )}
          </fieldset>
        ))}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {!result ? (
          <button type="submit" disabled={saving}
            className="rounded-xl bg-ink px-5 py-3 font-semibold text-white disabled:opacity-60">
            {saving ? "Checking and saving..." : "Submit answers"}
          </button>
        ) : (
          <section role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
            <h2 className="text-xl font-extrabold">Your result: {result.score} / {result.question_count}</h2>
            <p className="mt-1 text-sm text-emerald-900">Your result was securely checked and saved to your learning history.</p>
          </section>
        )}
        <Link to="/assessments" className="ml-3 font-semibold underline">Back to practice centre</Link>
      </form>
    </div>
  );
}
