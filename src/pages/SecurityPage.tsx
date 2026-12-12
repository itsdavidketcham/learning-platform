import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

interface MfaFactor {
  id: string;
  friendly_name?: string;
  status: "verified" | "unverified";
}

interface PendingFactor {
  id: string;
  qrCode: string;
  secret: string;
}

function messageFrom(cause: unknown) {
  return cause instanceof Error ? cause.message : "An unexpected error occurred.";
}

export default function SecurityPage() {
  const { session, loading } = useAuth();
  const [factors, setFactors] = useState<MfaFactor[]>([]);
  const [pendingFactor, setPendingFactor] = useState<PendingFactor | null>(null);
  const [code, setCode] = useState("");
  const [assurance, setAssurance] = useState("Checking");
  const [pageLoading, setPageLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const client = supabase;
    if (!session || !client) {
      setPageLoading(false);
      return;
    }

    let active = true;
    async function loadSecurityState() {
      setPageLoading(true);
      setError("");
      try {
        if (!client) throw new Error("Security settings are unavailable because Supabase is not configured.");
        const [factorResult, assuranceResult] = await Promise.all([
          client.auth.mfa.listFactors(),
          client.auth.mfa.getAuthenticatorAssuranceLevel(),
        ]);
        if (factorResult.error) throw factorResult.error;
        if (assuranceResult.error) throw assuranceResult.error;
        if (active) {
          setFactors(factorResult.data.all.map((factor) => ({
            id: factor.id,
            friendly_name: factor.friendly_name,
            status: factor.status,
          })));
          setAssurance(assuranceResult.data.currentLevel ?? "Not available");
        }
      } catch (cause) {
        if (active) setError(messageFrom(cause));
      } finally {
        if (active) setPageLoading(false);
      }
    }

    void loadSecurityState();
    return () => { active = false; };
  }, [session]);

  if (loading) {
    return <p role="status" className="py-12 text-center text-slate-600">Loading your account...</p>;
  }
  if (!session) return <Navigate to="/login" replace />;

  const hasUnverifiedFactor = factors.some((factor) => factor.status === "unverified");
  const verifiedFactors = factors.filter((factor) => factor.status === "verified");

  async function reloadFactors() {
    const client = supabase;
    if (!client) return;
    const [{ data: factorData, error: factorError }, { data: assuranceData, error: assuranceError }] = await Promise.all([
      client.auth.mfa.listFactors(),
      client.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    if (factorError) throw factorError;
    if (assuranceError) throw assuranceError;
    setFactors(factorData.all.map((factor) => ({
      id: factor.id,
      friendly_name: factor.friendly_name,
      status: factor.status,
    })));
    setAssurance(assuranceData.currentLevel ?? "Not available");
  }

  async function beginEnrollment() {
    if (!supabase) {
      setError("Multi-factor authentication is unavailable because Supabase is not configured.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Lumo Learn authenticator",
      });
      if (enrollError) throw enrollError;
      setPendingFactor({ id: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
      setCode("");
    } catch (cause) {
      setError(`Authenticator setup could not begin: ${messageFrom(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  async function verifyEnrollment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !pendingFactor) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
        factorId: pendingFactor.id,
        code: code.trim(),
      });
      if (verifyError) throw verifyError;
      setPendingFactor(null);
      setCode("");
      setNotice("Authenticator enabled and verified for this account.");
      await reloadFactors();
    } catch (cause) {
      setError(`The verification code was not accepted: ${messageFrom(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  async function removeFactor(factorId: string) {
    if (!supabase) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId });
      if (unenrollError) throw unenrollError;
      if (pendingFactor?.id === factorId) setPendingFactor(null);
      setNotice("Authenticator factor removed.");
      await reloadFactors();
    } catch (cause) {
      setError(`The authenticator could not be removed: ${messageFrom(cause)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <header className="rounded-3xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Account security</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Protect your account</h1>
        <p className="mt-3 text-slate-200">Manage authenticator-app verification for your Lumo Learn account.</p>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-teal">Multi-factor authentication</p>
            <h2 className="mt-1 text-2xl font-extrabold">Authenticator app</h2>
            <p className="mt-2 text-sm text-slate-600">Use a time-based one-time password from an authenticator app.</p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-bold">Session assurance: {assurance}</span>
        </div>

        {pageLoading ? (
          <p role="status" className="mt-5 text-sm text-slate-600">Checking security settings...</p>
        ) : (
          <>
            <div className="mt-5 space-y-2">
              {factors.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
                  No authenticator is linked yet.
                </p>
              ) : factors.map((factor) => (
                <div key={factor.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                  <div>
                    <p className="font-semibold">{factor.friendly_name || "Authenticator app"}</p>
                    <p className="text-sm capitalize text-slate-600">{factor.status}</p>
                  </div>
                  <button type="button" disabled={busy} onClick={() => void removeFactor(factor.id)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60">
                    Remove
                  </button>
                </div>
              ))}
            </div>

            {pendingFactor ? (
              <form onSubmit={verifyEnrollment} className="mt-6 space-y-4 rounded-xl bg-slate-50 p-4 sm:p-5">
                <h3 className="text-lg font-bold">Scan and verify your authenticator</h3>
                <p className="text-sm text-slate-600">Scan this code in your authenticator app, then enter its current 6-digit code.</p>
                <img
                  src={`data:image/svg+xml;utf-8,${pendingFactor.qrCode}`}
                  alt="Authenticator setup QR code"
                  className="h-48 w-48 rounded-lg border border-slate-200 bg-white p-2"
                />
                <details>
                  <summary className="cursor-pointer text-sm font-semibold">Enter setup key instead</summary>
                  <code className="mt-2 block break-all rounded-lg bg-white p-3 text-sm">{pendingFactor.secret}</code>
                </details>
                <label className="block text-sm font-semibold">
                  Verification code
                  <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
                    value={code} onChange={(event) => setCode(event.target.value)}
                    className="mt-1 block w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal tracking-[0.3em]" />
                </label>
                <button type="submit" disabled={busy}
                  className="rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
                  {busy ? "Verifying..." : "Verify and enable"}
                </button>
              </form>
            ) : (
              <button type="button" disabled={busy || hasUnverifiedFactor} onClick={() => void beginEnrollment()}
                className="mt-5 rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60">
                Add authenticator
              </button>
            )}
          </>
        )}
      </section>

      {verifiedFactors.length > 0 && (
        <p className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-950">
          An authenticator is verified. For administrators, also configure Supabase Auth’s assurance policy to require AAL2 for privileged actions; this page alone does not enforce that server-side policy.
        </p>
      )}
      {hasUnverifiedFactor && !pendingFactor && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          An unfinished authenticator enrollment exists. Remove that unverified factor above before starting setup again.
        </p>
      )}

      <Link to="/dashboard" className="inline-flex font-semibold text-teal hover:underline">← Back to dashboard</Link>
    </div>
  );
}
