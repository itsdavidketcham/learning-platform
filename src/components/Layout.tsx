import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { useAppearance } from "./ThemeProvider";
import { supabase } from "../lib/supabase";
import { getSubject, parseGrade } from "../data/curriculum";
import { recordRecentSubject } from "../lib/recentSubjects";
import Avatar from "./Avatar";
import { getMessage, isUserProfile, type UserProfile } from "../lib/profiles";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const PRIMARY_LINKS = [
  ["/dashboard", "Dashboard"],
  ["/subjects", "Subjects"],
  ["/past-papers", "Past Papers"],
  ["/focus", "Focus Mode"],
] as const;
const EMAIL = "davidsarpong405@gmail.com";

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [recentSubjectError, setRecentSubjectError] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installMessage, setInstallMessage] = useState("");
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { session, offlineQueueCount, offlineSyncError, retryOfflineSync } = useAuth();
  const { appearance, setAppearance, error: appearanceError } = useAppearance();
  useEffect(() => {
    setOpen(false);
    setProfileOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId || !supabase) {
      setProfile(null);
      setProfileError("");
      setProfileLoading(false);
      return;
    }

    let active = true;
    const client = supabase;
    async function loadProfileSummary() {
      setProfileLoading(true);
      setProfileError("");
      try {
        const { data, error } = await client
          .from("profiles")
          .select("display_name, role, avatar_id")
          .eq("id", userId)
          .single();
        if (error) throw error;
        if (!isUserProfile(data)) throw new Error("Your account profile is invalid.");
        if (active) setProfile(data);
      } catch (cause) {
        if (active) setProfileError(getMessage(cause));
      } finally {
        if (active) setProfileLoading(false);
      }
    }
    void loadProfileSummary();
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if (!session || profileLoading || !profile || profile.avatar_id) return;
    if (pathname !== "/profile" && pathname !== "/onboarding/avatar") {
      navigate("/onboarding/avatar", { replace: true });
    }
  }, [navigate, pathname, profile, profileLoading, session]);

  useEffect(() => {
    const match = pathname.match(/^\/subjects\/([^/]+)\/([^/]+)/);
    if (!userId || !match) return;

    const subjectSlug = match[1];
    const subject = getSubject(subjectSlug);
    const grade = parseGrade(match[2]);
    if (!subject || !grade) return;

    try {
      recordRecentSubject(userId, subject.slug, grade);
      setRecentSubjectError("");
    } catch (cause) {
      setRecentSubjectError(cause instanceof Error ? cause.message : "Recent subjects could not be saved.");
    }
  }, [pathname, session?.user.id]);
  const cls = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-2 text-sm font-medium ${isActive ? "bg-ink text-white" : "hover:bg-slate-200"}`;

  async function handleSignOut() {
    if (!supabase) {
      setSignOutError("Sign out is unavailable because Supabase is not configured.");
      return;
    }
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setSignOutError(error.message);
        return;
      }
      setSignOutError("");
      navigate("/");
    } catch (cause) {
      setSignOutError(cause instanceof Error ? cause.message : "Unable to sign out.");
    }
  }

  useEffect(() => {
    const updateStatus = () => setOnline(navigator.onLine);
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);
    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
    };
  }, []);

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setInstallMessage("Lumo Learn is installed on this device.");
    };
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function installApp() {
    if (!installPrompt) return;
    setInstallMessage("");
    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      setInstallPrompt(null);
      setInstallMessage(outcome === "accepted"
        ? "Lumo Learn is installing."
        : "Install was dismissed. You can install later from your browser menu.");
    } catch (cause) {
      setInstallMessage(cause instanceof Error
        ? `Installation could not start: ${cause.message}`
        : "Installation could not start.");
    }
  }

  const profileName = profile?.display_name || session?.user.email?.split("@")[0] || "Learner";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
            <img src="/lumo-icon.svg" alt="" className="h-9 w-9" />
            Lumo Learn
          </Link>
          <nav className="hidden gap-1 sm:flex" aria-label="Main">
            {PRIMARY_LINKS.map(([to, label]) => (
              <NavLink key={to} to={to} className={cls}>{label}</NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button type="button" aria-label={session ? `Open profile menu for ${profileName}` : "Open account menu"}
                aria-expanded={profileOpen} aria-controls="profile-menu" onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2 py-1.5 font-semibold hover:border-teal">
                <Avatar avatarId={profile?.avatar_id ?? null} name={profileName} size={34} decorative />
                <span className="hidden max-w-28 truncate text-sm md:block">{session ? profileName : "Account"}</span>
                <span aria-hidden="true" className="text-xs">▾</span>
              </button>
              {profileOpen && (
                <div id="profile-menu" className="absolute right-0 z-20 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  {session ? (
                    <>
                      <p className="truncate px-3 py-2 text-sm font-semibold">{profileName}</p>
                      <div className="my-1 border-t border-slate-200" />
                      <Link to="/profile" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">My Profile</Link>
                      <Link to="/profile?edit=1" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">Edit Profile</Link>
                      <Link to="/security" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">Account Settings</Link>
                      <Link to="/profile?avatar=1" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">Change Avatar</Link>
                      {profile?.role === "tutor" && <Link to="/tutor" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">Tutor Dashboard</Link>}
                      {profile?.role === "admin" && <Link to="/admin" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">Admin Dashboard</Link>}
                      <div className="my-1 border-t border-slate-200" />
                      <button type="button" onClick={() => void handleSignOut()}
                        className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-slate-100">
                        Sign Out
                      </button>
                    </>
                  ) : (
                    <>
                      <Link to="/login" className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-slate-100">Sign In</Link>
                      <Link to="/register" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">Create Account</Link>
                    </>
                  )}
                  {profileLoading && <p role="status" className="px-3 py-2 text-xs text-slate-500">Loading account...</p>}
                </div>
              )}
            </div>
            <button className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:hidden"
              aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
              {open ? "Close" : "Menu"}
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" className="flex flex-col gap-1 border-t border-slate-200 p-3 sm:hidden" aria-label="Mobile">
            {PRIMARY_LINKS.map(([to, label]) => (
              <NavLink key={to} to={to} className={cls}>{label}</NavLink>
            ))}
          </nav>
        )}
      </header>
      {signOutError && <p role="alert" className="mx-auto mt-3 w-full max-w-6xl px-4 text-sm text-red-700">{signOutError}</p>}
      {recentSubjectError && <p role="alert" className="mx-auto mt-3 w-full max-w-6xl px-4 text-sm text-amber-800">{recentSubjectError}</p>}
      {profileError && <p role="alert" className="mx-auto mt-3 w-full max-w-6xl px-4 text-sm text-amber-800">Profile details could not load: {profileError}</p>}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {!online && (
          <p role="status" className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            You’re offline. Focus sessions, journal check-ins, and quiz results can be saved on this device and will sync when you reconnect.
          </p>
        )}
        {offlineQueueCount > 0 && (
          <p role="status" className="mb-5 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-950">
            {offlineQueueCount} private item{offlineQueueCount === 1 ? "" : "s"} {online ? "waiting to sync" : "saved on this device and waiting to sync"}.
          </p>
        )}
        {offlineSyncError && (
          <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            <p>{offlineSyncError}</p>
            {online && offlineQueueCount > 0 && (
              <button type="button" onClick={retryOfflineSync} className="mt-2 font-semibold underline">
                Retry sync
              </button>
            )}
          </div>
        )}
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 text-sm text-slate-600 sm:grid-cols-[1fr_auto]">
          <div>
            <p className="font-semibold text-ink">Lumo Learn</p>
            <p className="mt-1">Free study support for Grade 10 to 12 learners in South Africa.</p>
            <nav aria-label="Help and support" className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              <Link to="/academic-support" className="font-semibold underline">Ask a Tutor</Link>
              <Link to="/contact" className="font-semibold underline">Contact Support</Link>
              <Link to="/help#faq" className="font-semibold underline">Frequently Asked Questions</Link>
            </nav>
            <p className="mt-3">Email: <a className="underline" href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 sm:justify-end">
            {installPrompt && (
              <button type="button" onClick={() => void installApp()}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold hover:border-teal hover:text-teal">
                Install app
              </button>
            )}
            <label className="flex items-center gap-2 font-semibold">
              Appearance
              <select value={appearance} onChange={(event) => {
                if (event.target.value === "light" || event.target.value === "dark" || event.target.value === "system") {
                  setAppearance(event.target.value);
                }
              }} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-normal text-ink">
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </select>
            </label>
          </div>
        </div>
        {installMessage && <p role="status" className="mx-auto max-w-6xl px-4 pb-4 text-sm text-slate-600">{installMessage}</p>}
        {appearanceError && <p role="alert" className="mx-auto max-w-6xl px-4 pb-4 text-sm text-red-700">{appearanceError}</p>}
      </footer>
    </div>
  );
}
