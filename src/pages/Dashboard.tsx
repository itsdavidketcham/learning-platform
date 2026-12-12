import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { GRADES, parseGrade, SUBJECTS, type GradeNumber } from "../data/curriculum";
import { readRecentSubjects, type RecentSubject } from "../lib/recentSubjects";
import { OFFLINE_QUEUE_CHANGE } from "../lib/offlineQueue";
import Avatar from "../components/Avatar";
import { isUserProfile, type UserProfile } from "../lib/profiles";
import {
  formatMinutes,
  isStudyActivity,
  isStudyGoals,
  isStudyMetrics,
  localDateKey,
  localMidnight,
  type StudyActivity,
  type StudyGoals,
  type StudyMetrics,
} from "../lib/studyActivity";

interface StudyTask {
  id: string;
  title: string;
  subjectSlug: string;
  grade: GradeNumber;
  completed: boolean;
}

interface RecentAssessment {
  id: string;
  assessment_slug: string;
  subject_slug: string;
  score: number;
  question_count: number;
  completed_at: string;
}

interface StudyData {
  date: string;
  goalMinutes: number;
  focusedMinutes: number;
  tasks: StudyTask[];
}

const GOAL_OPTIONS = [30, 60, 90, 120];
const WEEKLY_GOAL_OPTIONS = [120, 180, 300, 450, 600, 900, 1200];
const STORAGE_PREFIX = "lumo-learn-dashboard";
const DEFAULT_GOALS: StudyGoals = { daily_goal_minutes: 60, weekly_goal_minutes: 300 };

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

function isRecentAssessment(value: unknown): value is RecentAssessment {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" &&
    typeof row.assessment_slug === "string" &&
    typeof row.subject_slug === "string" &&
    typeof row.score === "number" &&
    Number.isInteger(row.score) &&
    typeof row.question_count === "number" &&
    Number.isInteger(row.question_count) &&
    typeof row.completed_at === "string";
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

function getErrorMessage(cause: unknown) {
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string") {
    return cause.message;
  }
  return "An unexpected error occurred.";
}

function ActivityBars({ title, data }: { title: string; data: { label: string; value: number }[] }) {
  const maximum = Math.max(1, ...data.map((item) => item.value));
  return (
    <div className="rounded-2xl bg-slate-50 p-4 sm:p-5">
      <h3 className="font-bold">{title}</h3>
      <div className="mt-4 flex h-40 items-end gap-2" role="img" aria-label={`${title} in minutes`}>
        {data.map((item) => (
          <div key={item.label} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2">
            <span className="text-xs font-semibold tabular-nums text-slate-600">{item.value}</span>
            <div
              className="w-full max-w-10 rounded-t-md bg-gradient-to-t from-teal to-cyan-400 shadow-sm transition-[height] duration-500"
              style={{ height: `${Math.max(4, Math.round((item.value / maximum) * 92))}px` }}
              title={`${item.label}: ${item.value} minutes`}
            />
            <span className="max-w-full truncate text-xs text-slate-600">{item.label}</span>
          </div>
        ))}
      </div>
      {data.every((item) => item.value === 0) && (
        <p className="mt-2 text-sm text-slate-600">Completed focus sessions will appear here.</p>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { session, loading, error: authError } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileError, setProfileError] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [studyData, setStudyData] = useState<StudyData>(() => createStudyData());
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const [storageError, setStorageError] = useState("");
  const [studyMetrics, setStudyMetrics] = useState<StudyMetrics | null>(null);
  const [studyStreak, setStudyStreak] = useState<number | null>(null);
  const [studyActivity, setStudyActivity] = useState<StudyActivity[]>([]);
  const [recentSubjects, setRecentSubjects] = useState<RecentSubject[]>([]);
  const [recentSubjectsError, setRecentSubjectsError] = useState("");
  const [recentAssessments, setRecentAssessments] = useState<RecentAssessment[]>([]);
  const [assessmentHistoryError, setAssessmentHistoryError] = useState("");
  const [assessmentHistoryLoading, setAssessmentHistoryLoading] = useState(true);
  const [otherSessionsBusy, setOtherSessionsBusy] = useState(false);
  const [sessionManagementMessage, setSessionManagementMessage] = useState("");
  const [studyGoals, setStudyGoals] = useState<StudyGoals>(DEFAULT_GOALS);
  const [studyInsightsLoading, setStudyInsightsLoading] = useState(true);
  const [studyInsightsError, setStudyInsightsError] = useState("");
  const [goalSaving, setGoalSaving] = useState(false);
  const [selectedGrade, setSelectedGrade] = useState<GradeNumber>(10);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState(SUBJECTS[0]?.slug ?? "");
  const [taskGrade, setTaskGrade] = useState<GradeNumber>(10);
  const [activityView, setActivityView] = useState<"daily" | "weekly" | "monthly" | "subjects">("daily");
  const [offlineQueueRefresh, setOfflineQueueRefresh] = useState(0);

  const userId = session?.user.id;

  useEffect(() => {
    const refreshOfflineData = () => setOfflineQueueRefresh((current) => current + 1);
    window.addEventListener(OFFLINE_QUEUE_CHANGE, refreshOfflineData);
    return () => window.removeEventListener(OFFLINE_QUEUE_CHANGE, refreshOfflineData);
  }, []);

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
          .select("display_name, role, avatar_id")
          .eq("id", profileUserId)
          .single();
        if (!active) return;
        if (error) setProfileError(error.message);
        else if (isUserProfile(data)) setProfile(data);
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
    if (!userId || !supabase) {
      setStudyInsightsLoading(false);
      setStudyInsightsError("Study activity is unavailable because Supabase is not configured.");
      return;
    }

    let active = true;
    const client = supabase;
    const now = new Date();
    const todayStart = localMidnight(now);
    const weekStart = new Date(todayStart);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const activityStart = new Date(todayStart);
    activityStart.setMonth(activityStart.getMonth() - 6);
    activityStart.setDate(1);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Johannesburg";

    async function loadStudyInsights() {
      setStudyInsightsLoading(true);
      setStudyInsightsError("");
      try {
        const [metricsResult, activityResult, streakResult, goalsResult] = await Promise.all([
          client.rpc("get_my_study_metrics", {
            p_today_start: todayStart.toISOString(),
            p_week_start: weekStart.toISOString(),
          }),
          client.rpc("get_my_study_activity", {
            p_from: activityStart.toISOString(),
            p_timezone: timezone,
          }),
          client.rpc("get_my_study_streak", { p_timezone: timezone }),
          client.from("study_goals")
            .select("daily_goal_minutes, weekly_goal_minutes")
            .eq("user_id", userId)
            .maybeSingle(),
        ]);
        if (metricsResult.error) throw metricsResult.error;
        if (activityResult.error) throw activityResult.error;
        if (streakResult.error) throw streakResult.error;
        if (goalsResult.error) throw goalsResult.error;

        const metricsRow = Array.isArray(metricsResult.data) ? metricsResult.data[0] : null;
        if (!isStudyMetrics(metricsRow)) {
          throw new Error("The study activity summary returned invalid data.");
        }
        if (typeof streakResult.data !== "number" || !Number.isInteger(streakResult.data) || streakResult.data < 0) {
          throw new Error("The study streak summary returned invalid data.");
        }
        const activities = Array.isArray(activityResult.data)
          ? activityResult.data.filter(isStudyActivity)
          : [];
        if (Array.isArray(activityResult.data) && activities.length !== activityResult.data.length) {
          throw new Error("Some study activity records are invalid.");
        }
        const goals = goalsResult.data === null ? DEFAULT_GOALS : goalsResult.data;
        if (!isStudyGoals(goals)) {
          throw new Error("The saved study goals returned invalid data.");
        }
        if (!active) return;
        setStudyMetrics(metricsRow);
        setStudyStreak(streakResult.data);
        setStudyActivity(activities);
        setStudyGoals(goals);
      } catch (cause) {
        if (!active) return;
        setStudyInsightsError(getErrorMessage(cause));
      } finally {
        if (active) setStudyInsightsLoading(false);
      }
    }

    void loadStudyInsights();
    return () => { active = false; };
  }, [offlineQueueRefresh, userId]);

  useEffect(() => {
    if (!userId) return;
    try {
      setRecentSubjects(readRecentSubjects(userId));
      setRecentSubjectsError("");
    } catch (cause) {
      setRecentSubjectsError(cause instanceof Error ? cause.message : "Recent subjects could not be loaded.");
    }
  }, [userId]);

  useEffect(() => {
    const client = supabase;
    if (!userId || !client) {
      setAssessmentHistoryLoading(false);
      setAssessmentHistoryError("Assessment history is unavailable because Supabase is not configured.");
      return;
    }

    let active = true;
    async function loadRecentAssessments() {
      setAssessmentHistoryLoading(true);
      setAssessmentHistoryError("");
      try {
        if (!client) throw new Error("Assessment history is unavailable because Supabase is not configured.");
        const { data, error } = await client
          .from("assessment_attempts")
          .select("id, assessment_slug, subject_slug, score, question_count, completed_at")
          .eq("user_id", userId)
          .order("completed_at", { ascending: false })
          .limit(5);
        if (error) throw error;
        const rows = Array.isArray(data) ? data.filter(isRecentAssessment) : [];
        if (!Array.isArray(data) || rows.length !== data.length) {
          throw new Error("Recent assessment results returned invalid data.");
        }
        if (active) setRecentAssessments(rows);
      } catch (cause) {
        if (active) setAssessmentHistoryError(getErrorMessage(cause));
      } finally {
        if (active) setAssessmentHistoryLoading(false);
      }
    }

    void loadRecentAssessments();
    return () => { active = false; };
  }, [offlineQueueRefresh, userId]);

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

  const completedTasks = studyData.tasks.filter((task) => task.completed).length;
  const taskProgress = studyData.tasks.length
    ? Math.round((completedTasks / studyData.tasks.length) * 100)
    : 0;
  const dailyMinutes = Math.floor((studyMetrics?.today_seconds ?? 0) / 60);
  const weeklyMinutes = Math.floor((studyMetrics?.week_seconds ?? 0) / 60);
  const dailyGoalProgress = Math.min(100, Math.round((dailyMinutes / studyGoals.daily_goal_minutes) * 100));
  const weeklyGoalProgress = Math.min(100, Math.round((weeklyMinutes / studyGoals.weekly_goal_minutes) * 100));
  const activityCharts = useMemo(() => {
    const dateTotals = new Map<string, number>();
    for (const item of studyActivity) {
      dateTotals.set(item.activity_date, (dateTotals.get(item.activity_date) ?? 0) + item.duration_seconds);
    }

    const today = localMidnight(new Date());
    const daily = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      const key = localDateKey(date);
      return {
        label: date.toLocaleDateString("en-ZA", { weekday: "short" }),
        value: Math.floor((dateTotals.get(key) ?? 0) / 60),
      };
    });

    const currentWeek = new Date(today);
    currentWeek.setDate(currentWeek.getDate() - ((currentWeek.getDay() + 6) % 7));
    const weekly = Array.from({ length: 4 }, (_, index) => {
      const week = new Date(currentWeek);
      week.setDate(currentWeek.getDate() - (3 - index) * 7);
      const nextWeek = new Date(week);
      nextWeek.setDate(week.getDate() + 7);
      const seconds = studyActivity.reduce((sum, item) => {
        const parts = item.activity_date.split("-").map(Number);
        const activityDate = new Date(parts[0], parts[1] - 1, parts[2]);
        return activityDate >= week && activityDate < nextWeek ? sum + item.duration_seconds : sum;
      }, 0);
      const weeksAgo = 3 - index;
      return {
        label: index === 3 ? "This week" : `${weeksAgo} ${weeksAgo === 1 ? "week" : "weeks"} ago`,
        value: Math.floor(seconds / 60),
      };
    });

    const monthly = Array.from({ length: 6 }, (_, index) => {
      const month = new Date(today.getFullYear(), today.getMonth() - (5 - index), 1);
      const prefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
      const seconds = studyActivity.reduce(
        (sum, item) => item.activity_date.startsWith(prefix) ? sum + item.duration_seconds : sum,
        0,
      );
      return {
        label: month.toLocaleDateString("en-ZA", { month: "short" }),
        value: Math.floor(seconds / 60),
      };
    });

    const recentCutoff = new Date(today);
    recentCutoff.setDate(today.getDate() - 29);
    const subjectCutoff = localDateKey(recentCutoff);
    const subjects = SUBJECTS.map((subject) => ({
      label: subject.name,
      value: Math.floor(studyActivity.reduce(
        (sum, item) => item.subject_slug === subject.slug && item.activity_date >= subjectCutoff
          ? sum + item.duration_seconds
          : sum,
        0,
      ) / 60),
    }));
    return { daily, weekly, monthly, subjects };
  }, [studyActivity]);

  if (loading) {
    return <p role="status" className="py-12 text-center text-slate-600">Loading your account...</p>;
  }
  if (!session) return <Navigate to="/login" replace />;

  const displayName = profile?.display_name || session.user.email?.split("@")[0] || "Learner";
  const activityChart = {
    daily: { title: "Daily activity · past 7 days", data: activityCharts.daily },
    weekly: { title: "Weekly activity · past 4 weeks", data: activityCharts.weekly },
    monthly: { title: "Monthly activity · past 6 months", data: activityCharts.monthly },
    subjects: { title: "Subject time · past 30 days", data: activityCharts.subjects },
  }[activityView];

  async function updateStudyGoal(field: "daily_goal_minutes" | "weekly_goal_minutes", value: number) {
    if (!supabase || !userId) {
      setStudyInsightsError("Your study goal could not be saved because your account is unavailable.");
      return;
    }
    const updatedGoals = { ...studyGoals, [field]: value };
    setGoalSaving(true);
    setStudyInsightsError("");
    try {
      const { error } = await supabase.from("study_goals").upsert(
        { user_id: userId, ...updatedGoals, updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
      if (error) throw error;
      setStudyGoals(updatedGoals);
    } catch (cause) {
      setStudyInsightsError(getErrorMessage(cause));
    } finally {
      setGoalSaving(false);
    }
  }

  async function signOutOtherSessions() {
    if (!supabase) {
      setSessionManagementMessage("Session management is unavailable because Supabase is not configured.");
      return;
    }
    setOtherSessionsBusy(true);
    setSessionManagementMessage("");
    try {
      const { error } = await supabase.auth.signOut({ scope: "others" });
      if (error) throw error;
      setSessionManagementMessage("Other active sessions have been signed out. This device remains signed in.");
    } catch (cause) {
      setSessionManagementMessage(`Other sessions could not be signed out: ${getErrorMessage(cause)}`);
    } finally {
      setOtherSessionsBusy(false);
    }
  }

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

  return (
    <div className="space-y-7">
      <section className="graph-paper relative isolate overflow-hidden rounded-3xl border border-slate-200 bg-white px-6 py-8 shadow-sm sm:px-9 sm:py-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-20 -z-10 h-64 w-64 rounded-full bg-emerald-100/60" />
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal">Your learning dashboard</p>
        <div className="mt-3 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar avatarId={profile?.avatar_id ?? null} name={displayName} size={72} />
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">{getGreeting(displayName)}</h1>
              <p className="mt-3 max-w-2xl text-slate-700">
                Small, focused steps add up. Check your progress, plan what’s next, and keep your learning momentum going.
              </p>
            </div>
          </div>
          <Link to="/focus" className="inline-flex shrink-0 items-center justify-center rounded-xl bg-ink px-5 py-3 font-semibold text-white shadow-lg shadow-ink/15 transition hover:-translate-y-0.5 hover:bg-slate-800">
            Start a focus session <span aria-hidden="true" className="ml-2">→</span>
          </Link>
        </div>
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm font-medium text-slate-600">
          {new Intl.DateTimeFormat("en-ZA", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}
          </p>
          <div className="flex flex-wrap gap-2" aria-label="Quick links">
            <Link to="/subjects" className="rounded-lg border border-slate-300 bg-white/80 px-3 py-2 text-sm font-semibold transition hover:border-teal hover:text-teal">Subjects</Link>
            <Link to="/study-resources" className="rounded-lg border border-slate-300 bg-white/80 px-3 py-2 text-sm font-semibold transition hover:border-teal hover:text-teal">Study Resources</Link>
            <Link to="/past-papers" className="rounded-lg border border-slate-300 bg-white/80 px-3 py-2 text-sm font-semibold transition hover:border-teal hover:text-teal">Past papers</Link>
            <Link to="/focus" className="rounded-lg border border-slate-300 bg-white/80 px-3 py-2 text-sm font-semibold transition hover:border-teal hover:text-teal">Focus Mode</Link>
            <Link to="/academic-support" className="rounded-lg border border-slate-300 bg-white/80 px-3 py-2 text-sm font-semibold transition hover:border-teal hover:text-teal">Ask a tutor</Link>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="recent-subjects-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <p className="text-sm font-bold uppercase tracking-wide text-teal">Pick up where you left off</p>
          <h2 id="recent-subjects-heading" className="mt-1 text-2xl font-extrabold">Recently accessed subjects</h2>
          {recentSubjectsError && <p role="alert" className="mt-3 text-sm text-amber-800">{recentSubjectsError}</p>}
          {recentSubjects.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
              Subjects you visit while signed in will appear here on this device.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {recentSubjects.map((item) => {
                const subject = SUBJECTS.find((candidate) => candidate.slug === item.subjectSlug);
                if (!subject) return null;
                return (
                  <li key={`${item.subjectSlug}-${item.grade}`}>
                    <Link to={`/subjects/${item.subjectSlug}/${item.grade}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
                      <span className="font-semibold">{subject.name} · Grade {item.grade}</span>
                      <span className="text-xs text-slate-500">
                        {new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium" }).format(new Date(item.accessedAt))}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="objectives-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <p className="text-sm font-bold uppercase tracking-wide text-teal">Your study plan</p>
          <h2 id="objectives-heading" className="mt-1 text-2xl font-extrabold">Upcoming learning objectives</h2>
          <p className="mt-2 text-sm text-slate-600">These are the next steps you have planned in today’s task list.</p>
          {studyData.tasks.filter((task) => !task.completed).length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
              Add an unfinished task to your plan to see your upcoming objectives here.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {studyData.tasks.filter((task) => !task.completed).slice(0, 5).map((task) => {
                const subject = SUBJECTS.find((item) => item.slug === task.subjectSlug);
                return (
                  <li key={task.id} className="rounded-xl border border-slate-200 p-3">
                    <p className="font-semibold">{task.title}</p>
                    <p className="mt-1 text-sm text-slate-600">{subject?.name ?? task.subjectSlug} · Grade {task.grade}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </section>

      <section aria-labelledby="assessment-history-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-teal">Practice and reflect</p>
            <h2 id="assessment-history-heading" className="mt-1 text-2xl font-extrabold">Recent quiz results</h2>
          </div>
          <Link to="/assessments" className="rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800">
            Take a practice quiz
          </Link>
        </div>
        {assessmentHistoryError && (
          <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            {assessmentHistoryError} Apply the study-features Supabase migration if this is a new deployment.
          </p>
        )}
        {assessmentHistoryLoading ? (
          <p role="status" className="mt-4 text-sm text-slate-600">Loading your saved quiz results...</p>
        ) : recentAssessments.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
            Completed practice quizzes will appear here.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recentAssessments.map((item) => {
              const subject = SUBJECTS.find((candidate) => candidate.slug === item.subject_slug);
              return (
                <li key={item.id} className="rounded-xl border border-slate-200 p-4">
                  <p className="font-bold">{subject?.name ?? item.subject_slug}</p>
                  <p className="mt-1 text-lg font-extrabold">{item.score} / {item.question_count}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.completed_at))}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {authError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{authError}</p>}
      {profileError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          We could not load your profile: {profileError}
        </p>
      )}
      {storageError && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {storageError} Your study tasks remain usable for this visit, but may not persist.
        </p>
      )}
      {studyInsightsError && (
        <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Study activity could not be loaded or saved: {studyInsightsError}
          {" "}Apply the study-features Supabase migration if this is a new deployment.
        </p>
      )}

      <section aria-label="Study progress" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg">
          <p className="text-sm font-semibold text-slate-600">Study time today</p>
          <p className="mt-2 text-3xl font-extrabold">
            {studyInsightsLoading ? "Loading" : formatMinutes(dailyMinutes)}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            All-time: {studyInsightsLoading ? "Loading" : formatMinutes(Math.floor((studyMetrics?.total_seconds ?? 0) / 60))}
          </p>
          {studyMetrics?.last_session_at && (
            <p className="mt-1 text-xs text-slate-500">
              Last session {new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(studyMetrics.last_session_at))}
            </p>
          )}
          <p className="mt-1 text-xs font-semibold text-slate-600">
            {studyInsightsLoading ? "Loading streak..." : `${studyStreak ?? 0}-day study streak`}
          </p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg">
          <label htmlFor="daily-goal" className="text-sm font-semibold text-slate-600">Daily study goal</label>
          <select
            id="daily-goal"
            value={studyGoals.daily_goal_minutes}
            disabled={goalSaving || studyInsightsLoading}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (GOAL_OPTIONS.includes(value)) void updateStudyGoal("daily_goal_minutes", value);
            }}
            className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold disabled:opacity-60"
          >
            {GOAL_OPTIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
          </select>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar"
            aria-label="Daily study goal progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={dailyGoalProgress}>
            <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${dailyGoalProgress}%` }} />
          </div>
          <p className="mt-2 text-sm text-slate-600">{dailyGoalProgress}% of your goal</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg">
          <label htmlFor="weekly-goal" className="text-sm font-semibold text-slate-600">Weekly study goal</label>
          <select
            id="weekly-goal"
            value={studyGoals.weekly_goal_minutes}
            disabled={goalSaving || studyInsightsLoading}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (WEEKLY_GOAL_OPTIONS.includes(value)) void updateStudyGoal("weekly_goal_minutes", value);
            }}
            className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold disabled:opacity-60"
          >
            {WEEKLY_GOAL_OPTIONS.map((minutes) => <option key={minutes} value={minutes}>{formatMinutes(minutes)}</option>)}
          </select>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar"
            aria-label="Weekly study goal progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={weeklyGoalProgress}>
            <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${weeklyGoalProgress}%` }} />
          </div>
          <p className="mt-2 text-sm text-slate-600">
            {formatMinutes(weeklyMinutes)} this week · {weeklyGoalProgress}% of your goal
          </p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg">
          <p className="text-sm font-semibold text-slate-600">Today's plan</p>
          <p className="mt-2 text-3xl font-extrabold">{completedTasks}<span className="text-lg font-semibold text-slate-500"> / {studyData.tasks.length}</span></p>
          <p className="mt-1 text-sm text-slate-600">
            {studyData.tasks.length ? `${taskProgress}% complete` : "Add a task to get started"}
          </p>
        </article>
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section aria-labelledby="focus-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <p className="text-sm font-bold uppercase tracking-wide text-teal">Focus session</p>
          <h2 id="focus-heading" className="mt-1 text-2xl font-extrabold">Make focused time count</h2>
          <p className="mt-2 text-sm text-slate-600">
            Choose a subject and record completed focus sessions to your private study history.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/focus" className="rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800">
              Open Focus Mode
            </Link>
            <Link to="/journal" className="rounded-lg border border-slate-300 px-5 py-3 font-semibold hover:bg-slate-50">
              Daily check-in
            </Link>
          </div>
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

      <section aria-labelledby="activity-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-teal">From completed sessions</p>
            <h2 id="activity-heading" className="mt-1 text-2xl font-extrabold">Your study activity</h2>
          </div>
          {studyInsightsLoading && <p role="status" className="text-sm text-slate-600">Loading activity...</p>}
        </div>
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Choose activity chart">
          {([
            ["daily", "Days"],
            ["weekly", "Weeks"],
            ["monthly", "Months"],
            ["subjects", "Subjects"],
          ] as const).map(([view, label]) => (
            <button key={view} type="button" aria-pressed={activityView === view}
              onClick={() => setActivityView(view)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${activityView === view ? "bg-ink text-white shadow-sm" : "border border-slate-300 bg-white hover:border-teal hover:text-teal"}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="mt-4">
          <ActivityBars title={activityChart.title} data={activityChart.data} />
        </div>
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

      <section aria-labelledby="help-support-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-bold uppercase tracking-wide text-teal">Here when you need us</p>
        <h2 id="help-support-heading" className="mt-1 text-2xl font-extrabold">Help &amp; Support</h2>
        <p className="mt-2 text-slate-600">Ask an academic question, contact the support team, or find answers to common questions.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/academic-support" className="rounded-lg bg-ink px-4 py-2.5 font-semibold text-white">Ask a tutor</Link>
          <Link to="/contact" className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold">Contact support</Link>
          <Link to="/help#faq" className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold">Frequently asked questions</Link>
        </div>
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
          <div className="flex flex-wrap gap-2">
            <Link to="/security" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50">Security settings</Link>
            <button type="button" disabled={otherSessionsBusy} onClick={() => void signOutOtherSessions()}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60">
              {otherSessionsBusy ? "Signing out..." : "Log out other devices"}
            </button>
            <span className="self-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">Account active</span>
          </div>
        </div>
        {sessionManagementMessage && <p role="status" className="mt-3 text-sm text-slate-600">{sessionManagementMessage}</p>}
      </section>
    </div>
  );
}
