import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

const LINKS = [["/subjects", "Subjects"], ["/past-papers", "Past papers"]] as const;
const EMAIL = import.meta.env.VITE_CONTACT_EMAIL ?? "support@example.com";

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { session } = useAuth();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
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

  const accountLink = session ? ["/dashboard", "Dashboard"] : ["/login", "Sign in"];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
            <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-mark text-ink">L</span>
            Lumo Learn
          </Link>
          <nav className="hidden gap-1 sm:flex" aria-label="Main">
            {LINKS.map(([to, label]) => <NavLink key={to} to={to} className={cls}>{label}</NavLink>)}
            <NavLink to={accountLink[0]} className={cls}>{accountLink[1]}</NavLink>
            {session && (
              <button className="rounded-md px-3 py-2 text-sm font-medium hover:bg-slate-200" onClick={handleSignOut}>
                Sign out
              </button>
            )}
          </nav>
          <button className="rounded-md border border-slate-300 px-3 py-2 text-sm sm:hidden"
            aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
            {open ? "Close" : "Menu"}
          </button>
        </div>
        {open && (
          <nav id="mobile-nav" className="flex flex-col gap-1 border-t border-slate-200 p-3 sm:hidden" aria-label="Mobile">
            {LINKS.map(([to, label]) => <NavLink key={to} to={to} className={cls}>{label}</NavLink>)}
            <NavLink to={accountLink[0]} className={cls}>{accountLink[1]}</NavLink>
            {session && (
              <button className="rounded-md px-3 py-2 text-left text-sm font-medium hover:bg-slate-200" onClick={handleSignOut}>
                Sign out
              </button>
            )}
          </nav>
        )}
      </header>
      {signOutError && <p role="alert" className="mx-auto mt-3 w-full max-w-6xl px-4 text-sm text-red-700">{signOutError}</p>}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8"><Outlet /></main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-slate-600 sm:flex-row sm:justify-between">
          <p>Lumo Learn: free study support for Grade 10 to 12 learners in South Africa.</p>
          <p>Contact: <a className="underline" href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
        </div>
      </footer>
    </div>
  );
}
