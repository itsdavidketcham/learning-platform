import { useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { SUBJECTS } from "../data/curriculum";
import StudyAudioPlayer from "../components/StudyAudioPlayer";
import { supabase } from "../lib/supabase";
import { OFFLINE_QUEUE_CHANGE, queueStudySession } from "../lib/offlineQueue";
import {
  formatMinutes,
  isStudyMetrics,
  isStudySession,
  type StudyMetrics,
  type StudySession,
} from "../lib/studyActivity";

type TimerMode = "focus" | "short-break" | "long-break";
type PendingSession = {
  id: string;
  user_id: string;
  subject_slug: string;
  topic: string | null;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  status: "completed";
};

const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

function messageFrom(cause: unknown) {
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string") {
    return cause.message;
  }
  return "An unexpected error occurred.";
}

function timerLabel(mode: TimerMode) {
  if (mode === "short-break") return "Short break";
  if (mode === "long-break") return "Long break";
  return "Focus";
}

export default function FocusMode() {
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const [mode, setMode] = useState<TimerMode>("focus");
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [customMinutes, setCustomMinutes] = useState("40");
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [subjectSlug, setSubjectSlug] = useState(SUBJECTS[0]?.slug ?? "");
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(true);
  const [history, setHistory] = useState<StudySession[]>([]);
  const [totalMetrics, setTotalMetrics] = useState<StudyMetrics | null>(null);
  const [sessionCount, setSessionCount] = useState(0);
  const [pendingSession, setPendingSession] = useState<PendingSession | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const remainingRef = useRef(25 * 60);
  const elapsedRef = useRef(0);
  const modeRef = useRef<TimerMode>("focus");
  const startedAtRef = useRef<string | null>(null);
  const lastActivityRef = useRef(Date.now());
  const completionRef = useRef<(seconds: number) => void>(() => undefined);

  useEffect(() => {
    const handleQueueChange = () => setHistoryRefresh((current) => current + 1);
    window.addEventListener(OFFLINE_QUEUE_CHANGE, handleQueueChange);
    return () => window.removeEventListener(OFFLINE_QUEUE_CHANGE, handleQueueChange);
  }, []);

  useEffect(() => {
    if (!userId || !supabase) {
      setHistoryLoading(false);
      setHistoryError("Study history is unavailable because Supabase is not configured.");
      return;
    }

    let active = true;
    const client = supabase;
    setHistory([]);
    setTotalMetrics(null);
    setSessionCount(0);
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(todayStart);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));

    async function loadHistory() {
      setHistoryLoading(true);
      setHistoryError("");
      try {
        const [historyResult, metricsResult, countResult] = await Promise.all([
          client.from("study_sessions")
            .select("id, subject_slug, topic, started_at, ended_at, duration_seconds")
            .eq("user_id", userId)
            .eq("status", "completed")
            .order("ended_at", { ascending: false })
            .limit(10),
          client.rpc("get_my_study_metrics", {
            p_today_start: todayStart.toISOString(),
            p_week_start: weekStart.toISOString(),
          }),
          client.from("study_sessions")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .eq("status", "completed"),
        ]);
        if (historyResult.error) throw historyResult.error;
        if (metricsResult.error) throw metricsResult.error;
        if (countResult.error) throw countResult.error;
        const rows = Array.isArray(historyResult.data)
          ? historyResult.data.filter(isStudySession)
          : [];
        if (Array.isArray(historyResult.data) && rows.length !== historyResult.data.length) {
          throw new Error("Some saved study sessions are invalid.");
        }
        const metricsRow = Array.isArray(metricsResult.data) ? metricsResult.data[0] : null;
        if (!isStudyMetrics(metricsRow)) {
          throw new Error("The study activity summary returned invalid data.");
        }
        if (!active) return;
        setHistory(rows);
        setTotalMetrics(metricsRow);
        setSessionCount(countResult.count ?? 0);
      } catch (cause) {
        if (!active) return;
        setHistoryError(messageFrom(cause));
      } finally {
        if (active) setHistoryLoading(false);
      }
    }

    void loadHistory();
    return () => { active = false; };
  }, [historyRefresh, userId]);

  completionRef.current = (seconds) => {
    if (!userId || !startedAtRef.current) {
      setSaveError("The completed focus session could not be saved because its start time is missing.");
      return;
    }
    const selectedSubject = SUBJECTS.find((item) => item.slug === subjectSlug);
    if (!selectedSubject) {
      setSaveError("Choose a supported subject before starting a focus session.");
      return;
    }
    const record: PendingSession = {
      id: crypto.randomUUID(),
      user_id: userId,
      subject_slug: selectedSubject.slug,
      topic: topic.trim() || null,
      started_at: startedAtRef.current,
      ended_at: new Date().toISOString(),
      duration_seconds: seconds,
      status: "completed",
    };
    setPendingSession(record);
    void saveSession(record);
  };

  useEffect(() => {
    if (!running) return;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "hidden") {
        setRunning(false);
        setMessage("Paused while this tab was hidden. Resume when you are ready.");
        return;
      }
      if (Date.now() - lastActivityRef.current >= IDLE_TIMEOUT_MS) {
        setRunning(false);
        setMessage("Paused after 15 minutes without activity so idle time is not counted.");
        return;
      }

      const next = remainingRef.current - 1;
      remainingRef.current = Math.max(0, next);
      if (modeRef.current === "focus") {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
      }
      setRemainingSeconds(Math.max(0, next));

      if (next <= 0) {
        setRunning(false);
        if (modeRef.current === "focus") {
          completionRef.current(elapsedRef.current);
          setMessage("Focus session complete.");
        } else {
          setMessage(`${timerLabel(modeRef.current)} complete.`);
        }
      }
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [running]);

  useEffect(() => {
    const recordActivity = () => { lastActivityRef.current = Date.now(); };
    const pauseOnBlur = () => {
      setRunning((current) => {
        if (current) setMessage("Paused when the browser lost focus. Resume when you are ready.");
        return false;
      });
    };
    const activityEvents: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "touchstart", "scroll"];
    for (const eventName of activityEvents) {
      window.addEventListener(eventName, recordActivity, { passive: true });
    }
    window.addEventListener("blur", pauseOnBlur);
    return () => {
      for (const eventName of activityEvents) {
        window.removeEventListener(eventName, recordActivity);
      }
      window.removeEventListener("blur", pauseOnBlur);
    };
  }, []);

  async function saveSession(record: PendingSession) {
    if (!supabase) {
      setSaveError("The focus session is ready but cannot be saved because Supabase is not configured.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      if (!navigator.onLine) {
        await queueStudySession(record);
        setPendingSession(null);
        setMessage("Focus session saved on this device. It will sync when you reconnect.");
        startedAtRef.current = null;
        return;
      }
      const { error } = await supabase.from("study_sessions").insert(record);
      if (error) throw error;
      setPendingSession(null);
      setMessage("Focus session saved to your study history.");
      startedAtRef.current = null;
      setHistoryRefresh((current) => current + 1);
    } catch (cause) {
      if (!navigator.onLine) {
        try {
          await queueStudySession(record);
          setPendingSession(null);
          setMessage("Focus session saved on this device. It will sync when you reconnect.");
          startedAtRef.current = null;
        } catch (queueCause) {
          setSaveError(`Your session could not be saved online or on this device: ${messageFrom(queueCause)}`);
        }
      } else {
        setSaveError(`Your completed session could not be saved: ${messageFrom(cause)}`);
      }
    } finally {
      setSaving(false);
    }
  }

  function beginFocus() {
    if (pendingSession) {
      setMessage("Save your completed session before starting another one.");
      return;
    }
    setSaveError("");
    setMessage("");
    if (remainingRef.current === 0 || modeRef.current !== "focus") {
      modeRef.current = "focus";
      setMode("focus");
      remainingRef.current = focusMinutes * 60;
      elapsedRef.current = 0;
      setRemainingSeconds(remainingRef.current);
      setElapsedSeconds(0);
      startedAtRef.current = new Date().toISOString();
      setPendingSession(null);
    } else if (!startedAtRef.current) {
      startedAtRef.current = new Date().toISOString();
    }
    lastActivityRef.current = Date.now();
    setRunning(true);
  }

  function beginBreak(nextMode: "short-break" | "long-break") {
    if (pendingSession) {
      setMessage("Save your completed session before starting a break.");
      return;
    }
    setSaveError("");
    setMessage("");
    modeRef.current = nextMode;
    setMode(nextMode);
    remainingRef.current = (nextMode === "short-break" ? 5 : 15) * 60;
    elapsedRef.current = 0;
    startedAtRef.current = null;
    setRemainingSeconds(remainingRef.current);
    setElapsedSeconds(0);
    lastActivityRef.current = Date.now();
    setRunning(true);
  }

  function pauseTimer() {
    setRunning(false);
    setMessage("Timer paused.");
  }

  function resetTimer() {
    if (pendingSession) {
      setMessage("Save your completed session before resetting the timer.");
      return;
    }
    setRunning(false);
    modeRef.current = "focus";
    setMode("focus");
    remainingRef.current = focusMinutes * 60;
    elapsedRef.current = 0;
    startedAtRef.current = null;
    setRemainingSeconds(remainingRef.current);
    setElapsedSeconds(0);
    setPendingSession(null);
    setMessage("Timer reset. Any unfinished time was not added to your study history.");
    setSaveError("");
  }

  function changeFocusMinutes(value: number) {
    if (!Number.isInteger(value) || value < 5 || value > 180 || running || elapsedSeconds > 0) return;
    setFocusMinutes(value);
    remainingRef.current = value * 60;
    setRemainingSeconds(remainingRef.current);
  }

  if (loading) {
    return <p role="status" className="py-12 text-center text-slate-600">Loading your account...</p>;
  }
  if (!session) return <Navigate to="/login" replace />;

  const timerDisplay = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;
  const totalMinutes = Math.floor((totalMetrics?.total_seconds ?? 0) / 60);

  return (
    <div className="space-y-7">
      <header className="rounded-2xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Study productivity</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Focus Mode</h1>
        <p className="mt-3 max-w-2xl text-slate-200">
          Set a focus length, pick a subject, and save completed sessions to your private history.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section aria-labelledby="timer-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-wide text-teal">{timerLabel(mode)}</p>
              <h2 id="timer-heading" className="mt-1 text-2xl font-extrabold">Stay with one task</h2>
            </div>
            <label className="text-sm font-semibold text-slate-600">
              Focus length
              <select
                aria-label="Focus length"
                value={[25, 50].includes(focusMinutes) ? String(focusMinutes) : "custom"}
                disabled={running || elapsedSeconds > 0}
                onChange={(event) => {
                  if (event.target.value === "custom") {
                    changeFocusMinutes(Number(customMinutes));
                  } else {
                    changeFocusMinutes(Number(event.target.value));
                  }
                }}
                className="ml-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-ink disabled:bg-slate-100"
              >
                <option value="25">25 minutes</option>
                <option value="50">50 minutes</option>
                <option value="custom">Custom</option>
              </select>
            </label>
          </div>

          {![25, 50].includes(focusMinutes) && (
            <label className="mt-4 block max-w-xs text-sm font-semibold text-slate-600">
              Custom duration (5–180 minutes)
              <input
                type="number"
                min={5}
                max={180}
                value={customMinutes}
                disabled={running || elapsedSeconds > 0}
                onChange={(event) => {
                  setCustomMinutes(event.target.value);
                  const value = Number(event.target.value);
                  if (Number.isInteger(value) && value >= 5 && value <= 180) changeFocusMinutes(value);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:bg-slate-100"
              />
            </label>
          )}

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-600">
              Subject
              <select
                value={subjectSlug}
                disabled={running || elapsedSeconds > 0}
                onChange={(event) => setSubjectSlug(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 disabled:bg-slate-100"
              >
                {SUBJECTS.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-600">
              Topic (optional)
              <input
                maxLength={120}
                value={topic}
                disabled={running || elapsedSeconds > 0}
                onChange={(event) => setTopic(event.target.value)}
                placeholder="e.g. Quadratic equations"
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 disabled:bg-slate-100"
              />
            </label>
          </div>

          <p role="timer" aria-label={`${Math.floor(remainingSeconds / 60)} minutes ${remainingSeconds % 60} seconds remaining`}
            className="my-8 text-center text-7xl font-extrabold tabular-nums tracking-tight">
            {timerDisplay}
          </p>
          <p className="text-center text-sm text-slate-600">
            {mode === "focus" ? `${formatMinutes(Math.floor(elapsedSeconds / 60))} focused` : "Break time is not added to study totals."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {!running ? (
              <button type="button" disabled={saving} onClick={beginFocus}
                className="rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800">
                {elapsedSeconds > 0 ? "Resume focus" : "Start focus"}
              </button>
            ) : (
              <button type="button" disabled={saving} onClick={pauseTimer}
                className="rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800">
                Pause
              </button>
            )}
            <button type="button" disabled={saving || Boolean(pendingSession)} onClick={() => beginBreak("short-break")}
              className="rounded-lg border border-slate-300 px-4 py-3 font-semibold hover:bg-slate-50">
              Short break · 5 min
            </button>
            <button type="button" disabled={saving || Boolean(pendingSession)} onClick={() => beginBreak("long-break")}
              className="rounded-lg border border-slate-300 px-4 py-3 font-semibold hover:bg-slate-50">
              Long break · 15 min
            </button>
            <button type="button" disabled={saving || Boolean(pendingSession)} onClick={resetTimer}
              className="rounded-lg border border-slate-300 px-4 py-3 font-semibold hover:bg-slate-50">
              Reset
            </button>
          </div>
          {message && <p role="status" className="mt-4 text-center text-sm text-slate-700">{message}</p>}
          {saveError && (
            <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              <p role="alert">{saveError}</p>
              {pendingSession && (
                <button type="button" disabled={saving} onClick={() => void saveSession(pendingSession)}
                  className="mt-2 rounded-md border border-red-300 px-3 py-1.5 font-semibold disabled:opacity-60">
                  {saving ? "Saving..." : "Retry saving session"}
                </button>
              )}
            </div>
          )}
        </section>

        <section aria-labelledby="history-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <p className="text-sm font-bold uppercase tracking-wide text-teal">Your saved activity</p>
          <h2 id="history-heading" className="mt-1 text-2xl font-extrabold">Session history</h2>
          {historyError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{historyError}</p>}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <article className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm text-slate-600">Total focus time</p>
              <p className="mt-1 text-xl font-extrabold">{formatMinutes(totalMinutes)}</p>
            </article>
            <article className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm text-slate-600">Completed sessions</p>
              <p className="mt-1 text-xl font-extrabold">{sessionCount}</p>
            </article>
          </div>
          {historyLoading ? (
            <p role="status" className="mt-5 text-sm text-slate-600">Loading your sessions...</p>
          ) : history.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600">
              Completed focus sessions will appear here.
            </p>
          ) : (
            <ul className="mt-5 space-y-3">
              {history.map((item) => {
                const subject = SUBJECTS.find((entry) => entry.slug === item.subject_slug);
                return (
                  <li key={item.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{subject?.name ?? item.subject_slug}{item.topic ? ` · ${item.topic}` : ""}</p>
                      <p className="text-sm font-bold">{formatMinutes(Math.floor(item.duration_seconds / 60))}</p>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.ended_at))}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <StudyAudioPlayer />
      <Link to="/dashboard" className="inline-flex font-semibold text-teal hover:underline">← Back to dashboard</Link>
    </div>
  );
}
