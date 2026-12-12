import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

export default function ResetPasswordPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!supabase) {
      setError("Password recovery is not configured.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      navigate("/dashboard", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update your password.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p role="status" className="py-12 text-center text-slate-600">Checking your recovery session...</p>;
  }
  if (!session) {
    return (
      <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-extrabold">Recovery link unavailable</h1>
        <p className="mt-2 text-slate-600">Open the latest password-reset email on this device, or request a new link.</p>
        <Link to="/forgot-password" className="mt-5 inline-block font-semibold text-teal underline">Request a new link</Link>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <p className="text-sm font-semibold uppercase tracking-wide text-teal">Account recovery</p>
      <h1 className="mt-2 text-3xl font-extrabold">Choose a new password</h1>
      {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <form className="mt-6 space-y-4" onSubmit={updatePassword}>
        <label className="block text-sm font-semibold">
          New password
          <div className="mt-1 flex">
            <input
              autoComplete="new-password"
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
        </label>
        <label className="block text-sm font-semibold">
          Confirm new password
          <input
            autoComplete="new-password"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
            minLength={8}
            onChange={(event) => setConfirmation(event.target.value)}
            required
            type={showPassword ? "text" : "password"}
            value={confirmation}
          />
        </label>
        <button type="submit" disabled={busy}
          className="w-full rounded-lg bg-ink px-4 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60">
          {busy ? "Updating..." : "Update password"}
        </button>
      </form>
    </section>
  );
}
