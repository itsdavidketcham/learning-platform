import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

interface Profile {
  display_name: string;
  role: "student" | "tutor" | "admin";
}

function isProfile(value: unknown): value is Profile {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.display_name === "string" &&
    (candidate.role === "student" || candidate.role === "tutor" || candidate.role === "admin")
  );
}

export default function Dashboard() {
  const { session, loading, error: authError } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    if (!session || !supabase) {
      setProfileLoading(false);
      return;
    }

    const client = supabase;
    const userId = session.user.id;
    let active = true;
    async function loadProfile() {
      try {
        const { data, error } = await client
          .from("profiles")
          .select("display_name, role")
          .eq("id", userId)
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

  if (loading) {
    return <p role="status" className="py-12 text-center text-slate-600">Loading your account...</p>;
  }
  if (!session) return <Navigate to="/login" replace />;

  const displayName = profile?.display_name || session.user.email || "Learner";

  return (
    <div className="space-y-8">
      <section className="graph-paper rounded-2xl px-6 py-10 sm:px-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-teal">Your learning space</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Welcome, {displayName}</h1>
        <p className="mt-3 max-w-2xl text-slate-700">
          Your account is ready. Explore a subject and keep building your study routine.
        </p>
      </section>

      {authError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{authError}</p>}
      {profileError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          We could not load your profile: {profileError}
        </p>
      )}

      <section aria-labelledby="account-heading" className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 id="account-heading" className="text-xl font-bold">Account</h2>
        <p className="mt-2 text-slate-700">{session.user.email}</p>
        {profileLoading ? (
          <p role="status" className="mt-2 text-sm text-slate-600">Loading profile...</p>
        ) : profile ? (
          <p className="mt-2 text-sm text-slate-600">Account type: {profile.role}</p>
        ) : null}
      </section>

      <section aria-labelledby="next-heading">
        <h2 id="next-heading" className="text-xl font-bold">Continue learning</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Link className="rounded-xl border border-slate-200 bg-white p-5 hover:border-ink" to="/subjects">
            <h3 className="font-bold">Browse subjects</h3>
            <p className="mt-1 text-sm text-slate-600">Choose a subject, grade and topic to study.</p>
          </Link>
          <Link className="rounded-xl border border-slate-200 bg-white p-5 hover:border-ink" to="/past-papers">
            <h3 className="font-bold">Past papers</h3>
            <p className="mt-1 text-sm text-slate-600">Visit the examination preparation centre.</p>
          </Link>
        </div>
      </section>

      <p className="rounded-lg bg-slate-100 p-4 text-sm text-slate-700">
        Assessment history and progress tracking will be added with the assessment features in Stage 4.
      </p>
    </div>
  );
}
