import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { getMessage } from "../lib/profiles";
import { supabase } from "../lib/supabase";

const CONTACT_EMAIL = "davidsarpong405@gmail.com";

export default function ContactPage() {
  const { session } = useAuth();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submitEnquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setConfirmation("");
    if (!session || !supabase) {
      setError("Sign in to submit a support enquiry through Lumo Learn, or use the email link above.");
      return;
    }
    if (!session.user.email) {
      setError("Your account does not have an email address available. Please use the support email link above.");
      return;
    }
    setSaving(true);
    try {
      const { error: insertError } = await supabase.from("support_enquiries").insert({
        user_id: session.user.id,
        sender_email: session.user.email,
        subject: subject.trim(),
        message: message.trim(),
      });
      if (insertError) throw insertError;
      setSubject("");
      setMessage("");
      setConfirmation("Your enquiry was submitted to the Lumo Learn support inbox. Replies are not emailed automatically; use the support email above if you need a direct response.");
    } catch (cause) {
      setError(`Your enquiry could not be submitted: ${getMessage(cause)}`);
    } finally {
      setSaving(false);
    }
  }

  function prepareEmail() {
    const mailto = new URL(`mailto:${CONTACT_EMAIL}`);
    mailto.searchParams.set("subject", subject.trim());
    mailto.searchParams.set("body", message.trim());
    window.location.href = mailto.toString();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <header className="rounded-2xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Contact us</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">How can we help?</h1>
        <p className="mt-3 text-slate-200">
          Email the Lumo Learn team at{" "}
          <a className="font-semibold underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
        <h2 className="text-2xl font-extrabold">Contact support</h2>
        <p className="mt-2 text-sm text-slate-600">
          Signed-in users can submit this form to the support inbox. It does not send email automatically; you can also open a draft in your email app.
        </p>
        {!session && <p className="mt-3 text-sm text-slate-600"><Link to="/login" className="font-semibold underline">Sign in</Link> to submit an enquiry through Lumo Learn.</p>}
        <form onSubmit={submitEnquiry} className="mt-5 space-y-4">
          <label className="block text-sm font-semibold">
            Subject
            <input
              required
              maxLength={120}
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
            />
          </label>
          <label className="block text-sm font-semibold">
            Message
            <textarea
              required
              maxLength={5000}
              rows={6}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              className="mt-1 block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"
            />
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={saving || !session} className="rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:opacity-60">
              {saving ? "Submitting..." : "Submit enquiry"}
            </button>
            <button type="button" onClick={prepareEmail} className="rounded-lg border border-slate-300 px-5 py-3 font-semibold hover:bg-slate-50">
              Open email draft
            </button>
          </div>
        </form>
        {confirmation && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{confirmation}</p>}
      </section>
    </div>
  );
}
