import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { GRADES, parseGrade, SUBJECTS, type GradeNumber } from "../data/curriculum";

interface Profile {
  display_name: string;
  role: "student" | "tutor" | "admin";
}

interface StudyTask {
  id: string;
  title: string;
  subjectSlug: string;
  grade: GradeNumber;
  completed: boolean;
}

interface StudyData {
  date: string;
  goalMinutes: number;
  focusedMinutes: number;
  tasks: StudyTask[];
}

const GOAL_OPTIONS = [30, 60, 90, 120];
const STORAGE_PREFIX = "lumo-learn-dashboard";

function isProfile(value: unknown): value is Profile {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.display_name === "string" &&
    (candidate.role === "student" || candidate.role === "tutor" || candidate.role === "admin")
  );
}

function todayKey() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function createStudyData(goalMinutes = 60): StudyData {
  return { date: todayKey(), goalMinutes, focusedMinutes: 0, tasks: [] };
}

function isStudyTask(value: unknown): value is StudyTask {
  if (!value || typeof value !== "object") return false;
  const task = value as Record<string, unknown>;
  return (
    typeof task.id === "string" &&
    typeof task.title === "string" &&
    typeof task.subjectSlug === "string" &&
    SUBJECTS.some((subject) => subject.slug === task.subjectSlug) &&
    GRADES.some((grade) => grade === task.grade) &&
    typeof task.completed === "boolean"
  );
}

function isStudyData(value: unknown): value is StudyData {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return (
    typeof data.date === "string" &&
    typeof data.goalMinutes === "number" &&
    GOAL_OPTIONS.includes(data.goalMinutes) &&
    typeof data.focusedMinutes === "number" &&
    Number.isInteger(data.focusedMinutes) &&
    data.focusedMinutes >= 0 &&
    Array.isArray(data.tasks) &&
    data.tasks.every(isStudyTask)
  );
}

function readStudyData(userId: string): StudyData {
  const raw = window.localStorage.getItem(`${STORAGE_PREFIX}:${userId}`);
  if (!raw) return createStudyData();

  const parsed: unknown = JSON.parse(raw);
  if (!isStudyData(parsed)) {
    throw new Error("The saved dashboard data is invalid.");
  }
  if (parsed.date !== todayKey()) return createStudyData(parsed.goalMinutes);
  return parsed;
}

function getGreeting(name: string) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `${greeting}, ${name.split(/\s+/)[0]}`;
}

function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} hr ${remainingMinutes} min` : `${hours} hr`;
}

export default function Dashboard() {
  const { session, loading, error: authError } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [studyData, setStudyData] = useState<StudyData>(() => createStudyData());
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const [storageError, setStorageError] = useState("");
  const [timerMinutes, setTimerMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [selectedGrade, setSelectedGrade] = useState<GradeNumber>(10);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState(SUBJECTS[0]?.slug ?? "");
  const [taskGrade, setTaskGrade] = useState<GradeNumber>(10);

  const userId = session?.user.id;

  useEffect(() => {
    if (!session || !supabase) {
      setProfileLoading(false);
      return;
    }

    const client = supabase;
    const profileUserId = session.user.id;
    let active = true;
    async function loadProfile() {
      try {
        const { data, error } = await client
          .from("profiles")
          .select("display_name, role")
          .eq("id", profileUserId)
          .single();
        if (!active) return;
        if (error) setProfileError(error.message);
        else if (isProfile(data)) setProfile(data);
        else setProfileError("The profile data returned by Supabase is invalid.");
        setProfileLoading(false);
      } catch (cause) {
        if (!active) return;
        setProfileError(cause instanceof Error ? cause.message : "Unable to load your profile.");
        setProfileLoading(false);
      }
    }
    void loadProfile();

    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    if (!userId) return;
    try {
      setStudyData(readStudyData(userId));
      setStorageError("");
      setLoadedForUserId(userId);
    } catch (cause) {
      setLoadedForUserId(null);
      setStorageError(
        cause instanceof Error
          ? `Study progress could not be loaded: ${cause.message}`
          : "Study progress could not be loaded from this browser.",
      );
    }
  }, [userId]);

  useEffect(() => {
    if (!userId || loadedForUserId !== userId) return;
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}:${userId}`, JSON.stringify(studyData));
      setStorageError("");
    } catch (cause) {
      setStorageError(
        cause instanceof Error
          ? `Study progress could not be saved: ${cause.message}`
          : "Study progress could not be saved in this browser.",
      );
    }
  }, [loadedForUserId, studyData, userId]);

  useEffect(() => {
    if (!timerRunning) return;
    const intervalId = window.setInterval(() => {
      setSecondsLeft((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [timerRunning]);

  useEffect(() => {
    if (!timerRunning || secondsLeft > 0) return;
    setTimerRunning(false);
    setStudyData((current) => ({
      ...current,
      focusedMinutes: current.focusedMinutes + timerMinutes,
    }));
  }, [secondsLeft, timerMinutes, timerRunning]);

  if (loading) {
    return <p role="status" className="py-12 text-center text-slate-600">Loading your account...</p>;
  }
  if (!session) return <Navigate to="/login" replace />;

  const displayName = profile?.display_name || session.user.email?.split("@")[0] || "Learner";
  const completedTasks = studyData.tasks.filter((task) => task.completed).length;
  const goalProgress = Math.min(100, Math.round((studyData.focusedMinutes / studyData.goalMinutes) * 100));
  const taskProgress = studyData.tasks.length
    ? Math.round((completedTasks / studyData.tasks.length) * 100)
    : 0;
  const timerDisplay = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title) return;
    setStudyData((current) => ({
      ...current,
      tasks: [
        ...current.tasks,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          title,
          subjectSlug: taskSubject,
          grade: taskGrade,
          completed: false,
        },
      ],
    }));
    setTaskTitle("");
  }

  function changeTimerMinutes(minutes: number) {
    if (timerRunning || ![15, 25, 45].includes(minutes)) return;
    setTimerMinutes(minutes);
    setSecondsLeft(minutes * 60);
  }

  return (
    <div className="space-y-7">
      <section className="graph-paper overflow-hidden rounded-3xl border border-slate-200 bg-white px-6 py-8 sm:px-9 sm:py-10">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal">Your learning dashboard</p>
        <div className="mt-3 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">{getGreeting(displayName)}</h1>
            <p className="mt-3 max-w-2xl text-slate-700">
              A little focused study goes a long way. Set a goal, plan your next task, and get started.
            </p>
          </div>
          <Link to="/subjects" className="inline-flex shrink-0 items-center justify-center rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800">
            Browse subjects <span aria-hidden="true" className="ml-2">→</span>
          </Link>
        </div>
        <p className="mt-7 text-sm font-medium text-slate-600">
          {new Intl.DateTimeFormat("en-ZA", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}
        </p>
      </section>

      {authError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{authError}</p>}
      {profileError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          We could not load your profile: {profileError}
        </p>
      )}
      {storageError && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {storageError} Your tasks and timer remain usable for this visit, but may not persist.
        </p>
      )}

      <section aria-label="Today's progress" className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-semibold text-slate-600">Focused today</p>
          <p className="mt-2 text-3xl font-extrabold">{formatMinutes(studyData.focusedMinutes)}</p>
          <p className="mt-1 text-sm text-slate-600">Goal: {formatMinutes(studyData.goalMinutes)}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5">
          <label htmlFor="daily-goal" className="text-sm font-semibold text-slate-600">Daily study goal</label>
          <select
            id="daily-goal"
            value={studyData.goalMinutes}
            onChange={(event) => {
              const goalMinutes = Number(event.target.value);
              if (GOAL_OPTIONS.includes(goalMinutes)) {
                setStudyData((current) => ({ ...current, goalMinutes }));
              }
            }}
            className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold"
          >
            {GOAL_OPTIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
          </select>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar"
            aria-label="Daily study goal progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={goalProgress}>
            <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${goalProgress}%` }} />
          </div>
          <p className="mt-2 text-sm text-slate-600">{goalProgress}% of your goal</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-semibold text-slate-600">Today's plan</p>
          <p className="mt-2 text-3xl font-extrabold">{completedTasks}<span className="text-lg font-semibold text-slate-500"> / {studyData.tasks.length}</span></p>
          <p className="mt-1 text-sm text-slate-600">
            {studyData.tasks.length ? `${taskProgress}% complete` : "Add a task to get started"}
          </p>
        </article>
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section aria-labelledby="focus-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-wide text-teal">Focus session</p>
              <h2 id="focus-heading" className="mt-1 text-2xl font-extrabold">Study with a timer</h2>
            </div>
            <label className="text-sm font-semibold text-slate-600">
              Session
              <select
                aria-label="Focus session length"
                value={timerMinutes}
                disabled={timerRunning}
                onChange={(event) => changeTimerMinutes(Number(event.target.value))}
                className="ml-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-ink disabled:bg-slate-100"
              >
                {[15, 25, 45].map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
              </select>
            </label>
          </div>
          <p className="mt-2 text-sm text-slate-600">Finish a session to add its time to today's progress.</p>
          <p role="timer" aria-label={`${Math.floor(secondsLeft / 60)} minutes ${secondsLeft % 60} seconds remaining`}
            className="my-7 text-center text-6xl font-extrabold tabular-nums tracking-tight sm:text-7xl">
            {timerDisplay}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              disabled={timerRunning}
              onClick={() => {
                if (secondsLeft === 0) setSecondsLeft(timerMinutes * 60);
                setTimerRunning(true);
              }}
              className="min-w-28 rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {timerRunning ? "Focusing..." : secondsLeft === 0 || secondsLeft === timerMinutes * 60 ? "Start focus" : "Resume"}
            </button>
            {timerRunning && (
              <button type="button" onClick={() => setTimerRunning(false)}
                className="rounded-lg border border-slate-300 px-5 py-3 font-semibold hover:bg-slate-50">
                Pause
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setSecondsLeft(timerMinutes * 60);
              }}
              className="rounded-lg border border-slate-300 px-5 py-3 font-semibold hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
          <p className="mt-4 text-center text-xs text-slate-500">Progress is saved in this browser for your account.</p>
        </section>

        <section aria-labelledby="plan-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-teal">Make a plan</p>
            <h2 id="plan-heading" className="mt-1 text-2xl font-extrabold">Today's study tasks</h2>
            <p className="mt-2 text-sm text-slate-600">Your checklist is saved on this device.</p>
          </div>
          <form onSubmit={addTask} className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <label className="sm:col-span-2">
              <span className="sr-only">Task name</span>
              <input
                required
                maxLength={100}
                value={taskTitle}
                onChange={(event) => setTaskTitle(event.target.value)}
                placeholder="What do you want to study?"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              <span className="sr-only">Task subject</span>
              <select value={taskSubject} onChange={(event) => setTaskSubject(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
                {SUBJECTS.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
              </select>
            </label>
            <div className="flex gap-2">
              <label className="min-w-0 flex-1 text-sm font-medium text-slate-700">
                <span className="sr-only">Task grade</span>
                <select value={taskGrade} onChange={(event) => {
                  const grade = parseGrade(event.target.value);
                  if (grade) setTaskGrade(grade);
                }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
                  {GRADES.map((grade) => <option key={grade} value={grade}>Grade {grade}</option>)}
                </select>
              </label>
              <button type="submit" className="shrink-0 rounded-lg bg-mark px-4 py-2.5 font-bold text-ink hover:brightness-95">
                Add task
              </button>
            </div>
          </form>

          {studyData.tasks.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
              <p className="font-semibold">Your plan is clear</p>
              <p className="mt-1 text-sm text-slate-600">Add a task above, then check it off as you study.</p>
            </div>
          ) : (
            <ul className="mt-5 space-y-2">
              {studyData.tasks.map((task) => {
                const subject = SUBJECTS.find((item) => item.slug === task.subjectSlug);
                return (
                  <li key={task.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                    <input
                      type="checkbox"
                      checked={task.completed}
                      onChange={() => setStudyData((current) => ({
                        ...current,
                        tasks: current.tasks.map((item) =>
                          item.id === task.id ? { ...item, completed: !item.completed } : item,
                        ),
                      }))}
                      aria-label={`Mark ${task.title} as ${task.completed ? "not done" : "done"}`}
                      className="h-5 w-5 shrink-0 accent-teal"
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`break-words font-semibold ${task.completed ? "text-slate-500 line-through" : ""}`}>{task.title}</p>
                      <p className="text-xs text-slate-600">{subject?.name ?? task.subjectSlug} · Grade {task.grade}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStudyData((current) => ({
                        ...current,
                        tasks: current.tasks.filter((item) => item.id !== task.id),
                      }))}
                      aria-label={`Remove ${task.title}`}
                      className="rounded-md px-2 py-1 text-sm font-semibold text-slate-500 hover:bg-slate-100 hover:text-ink"
                    >
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </section>

      <section aria-labelledby="subjects-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-teal">Keep learning</p>
            <h2 id="subjects-heading" className="mt-1 text-2xl font-extrabold">Your subjects</h2>
          </div>
          <label className="text-sm font-semibold text-slate-600">
            Grade
            <select value={selectedGrade} onChange={(event) => {
              const grade = parseGrade(event.target.value);
              if (grade) setSelectedGrade(grade);
            }}
              className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
              {GRADES.map((grade) => <option key={grade} value={grade}>Grade {grade}</option>)}
            </select>
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {SUBJECTS.map((subject, index) => (
            <article key={subject.slug} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-start gap-4">
                <span aria-hidden="true" className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-lg font-extrabold ${subject.color}`}>
                  0{index + 1}
                </span>
                <div>
                  <h3 className="text-lg font-bold">{subject.name}</h3>
                  <p className="mt-1 text-sm text-slate-600">{subject.blurb}</p>
                </div>
              </div>
              <Link to={`/subjects/${subject.slug}/${selectedGrade}`}
                className="mt-5 inline-flex items-center font-semibold text-teal hover:underline">
                Explore Grade {selectedGrade} <span aria-hidden="true" className="ml-2">→</span>
              </Link>
            </article>
          ))}
        </div>
        <Link to="/past-papers" className="inline-flex rounded-lg border border-slate-300 bg-white px-4 py-3 font-semibold hover:bg-slate-50">
          Visit the past paper centre <span aria-hidden="true" className="ml-2">→</span>
        </Link>
      </section>

      <section aria-label="Account details" className="rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">Signed in as {session.user.email}</p>
            {profileLoading ? (
              <p role="status" className="mt-1 text-sm text-slate-600">Loading profile...</p>
            ) : profile ? (
              <p className="mt-1 text-sm capitalize text-slate-600">Account type: {profile.role}</p>
            ) : null}
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">Account active</span>
        </div>
      </section>
    </div>
  );
}
