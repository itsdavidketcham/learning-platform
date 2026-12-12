import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { setRememberDevice } from "../lib/authStorage";
import { supabase } from "../lib/supabase";

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDeviceChoice] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isRegister = mode === "register";

  if (session) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!supabase) {
      setError("Account sign-in is not configured yet. Add the Supabase URL and anon key to your environment.");
      return;
    }

    setBusy(true);
    try {
      if (isRegister) {
        setRememberDevice(true);
        const { data, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: name.trim() } },
        });
        if (authError) throw authError;
        if (data.session) navigate("/dashboard", { replace: true });
        else setMessage("Account created. Check your email to confirm your address, then sign in.");
      } else {
        setRememberDevice(rememberDevice);
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        navigate("/dashboard", { replace: true });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to complete your request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <p className="text-sm font-semibold uppercase tracking-wide text-teal">
        Lumo Learn account
      </p>
      <h1 className="mt-2 text-3xl font-extrabold">
        {isRegister ? "Create your account" : "Welcome back"}
      </h1>
      <p className="mt-2 text-slate-600">
        {isRegister ? "Sign up to start tracking your learning." : "Sign in to continue learning."}
      </p>

      {!supabase && (
        <p role="status" className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          Supabase is not connected yet. Follow the setup steps in the README and add the project URL and anon key.
        </p>
      )}
      {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {message && <p role="status" className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        {isRegister && (
          <label className="block text-sm font-semibold">
            Your name
            <input
              autoComplete="name"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
        )}
        <label className="block text-sm font-semibold">
          Email address
          <input
            autoComplete="email"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </label>
        <label className="block text-sm font-semibold">
          Password
          <div className="mt-1 flex">
            <input
              autoComplete={isRegister ? "new-password" : "current-password"}
              className="min-w-0 flex-1 rounded-l-lg border border-slate-300 px-3 py-2 font-normal"
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              required
              type={showPassword ? "text" : "password"}
              value={password}
            />
            <button type="button" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}
              className="rounded-r-lg border border-l-0 border-slate-300 px-3 text-xs font-semibold">
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          {isRegister && <span className="mt-1 block text-xs font-normal text-slate-600">Use at least 8 characters.</span>}
        </label>
        {!isRegister && (
          <p className="text-right text-sm">
            <Link className="font-semibold text-ink underline" to="/forgot-password">Forgot password?</Link>
          </p>
        )}
        {!isRegister && (
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={rememberDevice}
              onChange={(event) => setRememberDeviceChoice(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-teal" />
            <span>
              <span className="font-semibold">Remember this device</span>
              <span className="mt-0.5 block text-xs text-slate-600">
                {rememberDevice
                  ? "Stay signed in on this device."
                  : "Use a temporary session that ends when this browser tab is closed."}
              </span>
            </span>
          </label>
        )}
        <button
          className="w-full rounded-lg bg-ink px-4 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={busy || !supabase}
          type="submit"
        >
          {busy ? "Please wait..." : isRegister ? "Create account" : "Sign in"}
        </button>
      </form>

      <p className="mt-5 text-sm text-slate-600">
        {isRegister ? "Already registered? " : "New to Lumo Learn? "}
        <Link className="font-semibold text-ink underline" to={isRegister ? "/login" : "/register"}>
          {isRegister ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </section>
  );
}
