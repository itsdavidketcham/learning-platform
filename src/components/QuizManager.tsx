import { useEffect, useState, type FormEvent } from "react";
import { SUBJECTS, type GradeNumber, type Subject } from "../data/curriculum";
import { getMessage } from "../lib/profiles";
import { supabase } from "../lib/supabase";

interface QuizQuestion {
  prompt: string;
  options: string[];
  answer_index: number;
  explanation: string;
}

interface ManagedQuiz {
  id: string;
  subject_slug: string;
  grade: GradeNumber;
  title: string;
  description: string;
  questions: QuizQuestion[];
  is_published: boolean;
  updated_at: string;
}

const blankQuestion = (): QuizQuestion => ({
  prompt: "",
  options: ["", "", "", ""],
  answer_index: 0,
  explanation: "",
});

function isQuizQuestion(value: unknown): value is QuizQuestion {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.prompt === "string" &&
    Array.isArray(row.options) &&
    row.options.length >= 2 &&
    row.options.every((option) => typeof option === "string") &&
    typeof row.answer_index === "number" &&
    Number.isInteger(row.answer_index) &&
    row.answer_index >= 0 &&
    row.answer_index < row.options.length &&
    typeof row.explanation === "string";
}

function isManagedQuiz(value: unknown): value is ManagedQuiz {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" &&
    typeof row.subject_slug === "string" &&
    SUBJECTS.some((subject) => subject.slug === row.subject_slug) &&
    (row.grade === 10 || row.grade === 11 || row.grade === 12) &&
    typeof row.title === "string" &&
    typeof row.description === "string" &&
    Array.isArray(row.questions) &&
    row.questions.length > 0 &&
    row.questions.every(isQuizQuestion) &&
    typeof row.is_published === "boolean" &&
    typeof row.updated_at === "string";
}

export default function QuizManager({ allowedSubjects }: { allowedSubjects: Subject[] }) {
  const [quizzes, setQuizzes] = useState<ManagedQuiz[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [subjectSlug, setSubjectSlug] = useState(allowedSubjects[0]?.slug ?? "");
  const [grade, setGrade] = useState<GradeNumber>(10);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questions, setQuestions] = useState<QuizQuestion[]>([blankQuestion()]);
  const [published, setPublished] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function loadQuizzes() {
      if (!supabase || allowedSubjects.length === 0) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const { data, error: resultError } = await supabase
          .from("custom_quizzes")
          .select("id, subject_slug, grade, title, description, questions, is_published, updated_at")
          .in("subject_slug", allowedSubjects.map((subject) => subject.slug))
          .order("updated_at", { ascending: false });
        if (resultError) throw resultError;
        const rows = Array.isArray(data) ? data.filter(isManagedQuiz) : [];
        if (!Array.isArray(data) || rows.length !== data.length) {
          throw new Error("Quiz data returned an invalid shape.");
        }
        if (active) setQuizzes(rows);
      } catch (cause) {
        if (active) setError(`Quizzes could not be loaded: ${getMessage(cause)}`);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadQuizzes();
    return () => { active = false; };
  }, [allowedSubjects]);

  function resetForm() {
    setSelectedId("");
    setSubjectSlug(allowedSubjects[0]?.slug ?? "");
    setGrade(10);
    setTitle("");
    setDescription("");
    setQuestions([blankQuestion()]);
    setPublished(false);
    setError("");
    setMessage("");
  }

  function editQuiz(quiz: ManagedQuiz) {
    setSelectedId(quiz.id);
    setSubjectSlug(quiz.subject_slug);
    setGrade(quiz.grade);
    setTitle(quiz.title);
    setDescription(quiz.description);
    setQuestions(quiz.questions.map((question) => ({ ...question, options: [...question.options] })));
    setPublished(quiz.is_published);
    setError("");
    setMessage("");
  }

  function updateQuestion(index: number, patch: Partial<QuizQuestion>) {
    setQuestions((current) => current.map((question, questionIndex) =>
      questionIndex === index ? { ...question, ...patch } : question));
  }

  async function saveQuiz(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!supabase) {
      setError("Supabase is not configured.");
      return;
    }
    const invalidQuestion = questions.findIndex((question) =>
      !question.prompt.trim() ||
      question.options.length < 2 ||
      question.options.some((option) => !option.trim()) ||
      question.answer_index < 0 ||
      question.answer_index >= question.options.length ||
      !question.explanation.trim());
    if (invalidQuestion !== -1) {
      setError(`Complete the prompt, options, correct answer, and explanation for question ${invalidQuestion + 1}.`);
      return;
    }

    setSaving(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Sign in again before saving this quiz.");
      const payload = {
        ...(selectedId ? { id: selectedId } : {}),
        subject_slug: subjectSlug,
        grade,
        title: title.trim(),
        description: description.trim(),
        questions: questions.map((question) => ({
          ...question,
          prompt: question.prompt.trim(),
          options: question.options.map((option) => option.trim()),
          explanation: question.explanation.trim(),
        })),
        is_published: published,
        created_by: user.id,
        updated_at: new Date().toISOString(),
      };
      const { data, error: saveError } = await supabase
        .from("custom_quizzes")
        .upsert(payload)
        .select("id, subject_slug, grade, title, description, questions, is_published, updated_at")
        .single();
      if (saveError) throw saveError;
      if (!isManagedQuiz(data)) throw new Error("The saved quiz returned an invalid shape.");
      setQuizzes((current) => [data, ...current.filter((quiz) => quiz.id !== data.id)]);
      setMessage(data.is_published ? "Quiz saved and published." : "Quiz saved as a draft.");
      setSelectedId(data.id);
    } catch (cause) {
      setError(`Quiz could not be saved: ${getMessage(cause)}`);
    } finally {
      setSaving(false);
    }
  }

  async function deleteQuiz(quiz: ManagedQuiz) {
    if (!supabase || !window.confirm(`Delete “${quiz.title}”? This cannot be undone.`)) return;
    setError("");
    setMessage("");
    try {
      const { error: deleteError } = await supabase.from("custom_quizzes").delete().eq("id", quiz.id);
      if (deleteError) throw deleteError;
      setQuizzes((current) => current.filter((item) => item.id !== quiz.id));
      if (selectedId === quiz.id) resetForm();
      setMessage("Quiz deleted.");
    } catch (cause) {
      setError(`Quiz could not be deleted: ${getMessage(cause)}`);
    }
  }

  if (allowedSubjects.length === 0) {
    return <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600">No quiz-authoring subjects are assigned to this account.</p>;
  }

  return (
    <section aria-labelledby="quiz-management-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <p className="text-sm font-bold uppercase tracking-wide text-teal">Assessment tools</p>
      <h2 id="quiz-management-heading" className="mt-1 text-2xl font-extrabold">Quiz Management</h2>
      <p className="mt-2 text-sm text-slate-600">Questions are scored on the server. Draft quizzes are visible only to authorised editors.</p>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {message && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}

      <form onSubmit={saveQuiz} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            Quiz title
            <input required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
          </label>
          <label className="text-sm font-semibold">
            Subject
            <select value={subjectSlug} onChange={(event) => setSubjectSlug(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal">
              {allowedSubjects.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Grade
            <select value={grade} onChange={(event) => setGrade(Number(event.target.value) as GradeNumber)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal">
              {[10, 11, 12].map((item) => <option key={item} value={item}>Grade {item}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold">
            <input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} className="h-4 w-4 accent-teal" />
            Publish for learners
          </label>
        </div>
        <label className="block text-sm font-semibold">
          Description
          <textarea maxLength={1000} rows={2} value={description} onChange={(event) => setDescription(event.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
        </label>

        <div className="space-y-4">
          {questions.map((question, index) => (
            <fieldset key={index} className="rounded-xl border border-slate-200 p-4">
              <legend className="px-1 font-bold">Question {index + 1}</legend>
              <label className="block text-sm font-semibold">
                Prompt
                <input required maxLength={1000} value={question.prompt}
                  onChange={(event) => updateQuestion(index, { prompt: event.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {question.options.map((option, optionIndex) => (
                  <label key={optionIndex} className="text-sm font-semibold">
                    Option {optionIndex + 1}
                    <input required maxLength={500} value={option}
                      onChange={(event) => {
                        const nextOptions = [...question.options];
                        nextOptions[optionIndex] = event.target.value;
                        updateQuestion(index, { options: nextOptions });
                      }}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
                  </label>
                ))}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Correct option
                  <select value={question.answer_index} onChange={(event) => updateQuestion(index, { answer_index: Number(event.target.value) })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal">
                    {question.options.map((_, optionIndex) => <option key={optionIndex} value={optionIndex}>Option {optionIndex + 1}</option>)}
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Explanation
                  <input required maxLength={1000} value={question.explanation}
                    onChange={(event) => updateQuestion(index, { explanation: event.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
                </label>
              </div>
              <button type="button" disabled={questions.length === 1}
                onClick={() => setQuestions((current) => current.filter((_, questionIndex) => questionIndex !== index))}
                className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">
                Remove question
              </button>
            </fieldset>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={questions.length >= 50} onClick={() => setQuestions((current) => [...current, blankQuestion()])}
            className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold disabled:opacity-50">Add question</button>
          <button type="submit" disabled={saving}
            className="rounded-lg bg-ink px-4 py-2.5 font-semibold text-white disabled:opacity-60">
            {saving ? "Saving quiz..." : selectedId ? "Save changes" : "Create quiz"}
          </button>
          {selectedId && <button type="button" onClick={resetForm} className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold">New quiz</button>}
        </div>
      </form>

      <div className="mt-8">
        <h3 className="text-lg font-bold">Existing quizzes</h3>
        {loading && <p role="status" className="mt-2 text-sm text-slate-600">Loading quizzes...</p>}
        {!loading && quizzes.length === 0 && <p className="mt-2 text-sm text-slate-600">No quizzes have been created for these subjects.</p>}
        <ul className="mt-3 divide-y divide-slate-200">
          {quizzes.map((quiz) => (
            <li key={quiz.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold">{quiz.title}</p>
                <p className="text-sm text-slate-600">
                  {allowedSubjects.find((subject) => subject.slug === quiz.subject_slug)?.name} · Grade {quiz.grade} · {quiz.questions.length} questions · {quiz.is_published ? "Published" : "Draft"}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => editQuiz(quiz)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Edit</button>
                <button type="button" onClick={() => void deleteQuiz(quiz)} className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-800">Delete</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
