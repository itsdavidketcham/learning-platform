import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import Avatar from "../components/Avatar";
import { AVATARS, getAvatar } from "../data/avatars";
import { getMessage, isUserProfile, type UserProfile } from "../lib/profiles";
import { supabase } from "../lib/supabase";

export default function ProfilePage({ onboarding = false }: { onboarding?: boolean }) {
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editMode = onboarding || searchParams.get("edit") === "1" || searchParams.get("avatar") === "1";
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [avatarId, setAvatarId] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!userId || !supabase) {
      setProfileLoading(false);
      return;
    }

    let active = true;
    const client = supabase;
    async function loadProfile() {
      setProfileLoading(true);
      setError("");
      try {
        const { data, error: profileError } = await client
          .from("profiles")
          .select("display_name, role, avatar_id")
          .eq("id", userId)
          .single();
        if (profileError) throw profileError;
        if (!isUserProfile(data)) throw new Error("Your profile data is invalid.");
        if (!active) return;
        setProfile(data);
        setDisplayName(data.display_name);
        setAvatarId(data.avatar_id);
      } catch (cause) {
        if (active) setError(`Your profile could not be loaded: ${getMessage(cause)}`);
      } finally {
        if (active) setProfileLoading(false);
      }
    }
    void loadProfile();
    return () => { active = false; };
  }, [userId]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!supabase || !userId) {
      setError("Your profile could not be saved because your account is unavailable.");
      return;
    }
    const nextName = displayName.trim();
    if (!nextName || nextName.length > 80) {
      setError("Enter a name between 1 and 80 characters.");
      return;
    }
    if (!avatarId) {
      setError("Choose an avatar before continuing.");
      return;
    }

    setSaving(true);
    try {
      const { data, error: updateError } = await supabase
        .from("profiles")
        .update({ display_name: nextName, avatar_id: avatarId })
        .eq("id", userId)
        .select("display_name, role, avatar_id")
        .single();
      if (updateError) throw updateError;
      if (!isUserProfile(data)) throw new Error("The updated profile data is invalid.");
      setProfile(data);
      setDisplayName(data.display_name);
      setAvatarId(data.avatar_id);
      setMessage("Your profile has been saved.");
      navigate(onboarding ? "/dashboard" : "/profile", { replace: true });
    } catch (cause) {
      setError(`Your profile could not be saved: ${getMessage(cause)}`);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p role="status" className="py-12 text-center text-slate-600">Checking your account...</p>;
  if (!session) return <Navigate to="/login" replace />;

  const selectedAvatar = getAvatar(avatarId);
  const needsOnboarding = !profile?.avatar_id;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="rounded-3xl border border-slate-200 bg-white px-6 py-7 shadow-sm sm:px-8">
        <div className="flex items-center gap-4">
          <Avatar avatarId={avatarId} name={displayName || "Learner"} size={72} />
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-teal">
              {onboarding ? "Get started" : "Your account"}
            </p>
            <h1 className="mt-1 text-3xl font-extrabold">{onboarding ? "Choose your Lumo avatar" : "My profile"}</h1>
          </div>
        </div>
      </header>

      {profileLoading && <p role="status" className="text-slate-600">Loading your profile...</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">{message}</p>}

      {!profileLoading && !error && profile && (editMode || needsOnboarding) ? (
        <form onSubmit={saveProfile} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <label className="block text-sm font-semibold">
            Display name
            <input
              autoComplete="name"
              maxLength={80}
              required
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
            />
          </label>

          <fieldset>
            <legend className="text-sm font-semibold">Choose an avatar</legend>
            <p className="mt-1 text-sm text-slate-600">Your avatar is shown across your account. You can change it at any time.</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {AVATARS.map((avatar) => (
                <button
                  key={avatar.id}
                  type="button"
                  role="radio"
                  aria-checked={avatarId === avatar.id}
                  onClick={() => setAvatarId(avatar.id)}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition hover:border-teal ${
                    avatarId === avatar.id ? "border-teal bg-teal-50 ring-2 ring-teal/30" : "border-slate-200"
                  }`}
                >
                  <Avatar avatarId={avatar.id} name={avatar.label} size={44} decorative />
                  <span className="font-semibold">{avatar.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-4 text-sm text-slate-600">
              Preview: <span className="font-semibold">{selectedAvatar.label}</span>
            </p>
          </fieldset>

          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={saving}
              className="rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60">
              {saving ? "Saving..." : onboarding ? "Save and continue" : "Save profile"}
            </button>
            {!onboarding && (
              <Link to="/profile" className="rounded-lg border border-slate-300 px-5 py-3 font-semibold">
                Cancel
              </Link>
            )}
          </div>
        </form>
      ) : !profileLoading && !error && profile ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-slate-600">Display name</dt>
              <dd className="mt-1 font-semibold">{profile.display_name}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-600">Email</dt>
              <dd className="mt-1 font-semibold">{session.user.email ?? "Not available"}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-600">Account type</dt>
              <dd className="mt-1 font-semibold capitalize">{profile.role}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-600">Avatar</dt>
              <dd className="mt-1 font-semibold">{selectedAvatar.label}</dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/profile?edit=1" className="rounded-lg bg-ink px-4 py-2.5 font-semibold text-white">Edit profile</Link>
            <Link to="/profile?avatar=1" className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold">Change avatar</Link>
            <Link to="/security" className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold">Account settings</Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
