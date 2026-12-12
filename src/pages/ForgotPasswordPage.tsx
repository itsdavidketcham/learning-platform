import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function sendResetLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!supabase) {
      setError("Password recovery is not configured. Add the Supabase URL and anon key to the environment.");
      return;
    }

    setBusy(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) throw resetError;
      setMessage("If an account exists for that address, password reset instructions have been sent.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to request a password reset.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <p className="text-sm font-semibold uppercase tracking-wide text-teal">Account recovery</p>
      <h1 className="mt-2 text-3xl font-extrabold">Reset your password</h1>
      <p className="mt-2 text-slate-600">We’ll request a secure reset link from Supabase Authentication.</p>
      {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {message && <p role="status" className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}
      <form className="mt-6 space-y-4" onSubmit={sendResetLink}>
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
        <button type="submit" disabled={busy || !supabase}
          className="w-full rounded-lg bg-ink px-4 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60">
          {busy ? "Sending..." : "Send reset link"}
        </button>
      </form>
      <p className="mt-5 text-sm text-slate-600"><Link to="/login" className="font-semibold underline">Back to sign in</Link></p>
    </section>
  );
}
