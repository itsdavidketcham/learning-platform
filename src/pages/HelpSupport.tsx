import { Link } from "react-router-dom";

const CONTACT_EMAIL = "davidsarpong405@gmail.com";

const FAQS = [
  {
    question: "How do I find lessons for my grade?",
    answer: "Open Subjects, choose a subject and grade, then select a topic to view the available learning material.",
  },
  {
    question: "How do I reset my password?",
    answer: "Use the Forgot password link on the sign-in page. The reset email returns you to Lumo Learn to choose a new password.",
  },
  {
    question: "Can I use past papers offline?",
    answer: "Yes. Save up to five public PDFs from Past Papers on this browser/device. Offline progress syncs after you reconnect and reopen the app.",
  },
  {
    question: "Who can see my journal and study progress?",
    answer: "Your private journal and study records are scoped to your account. Administrators do not receive access to private journal text through the learner interface.",
  },
  {
    question: "How do I ask an academic question?",
    answer: "Sign in and open Ask a Tutor. Your conversation is visible to you and the tutor assigned to help, as well as authorised administrators.",
  },
];

export default function HelpSupport() {
  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <header className="rounded-3xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Support centre</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Help &amp; Support</h1>
        <p className="mt-3 max-w-2xl text-slate-200">Get academic help, contact the Lumo Learn team, or find a quick answer.</p>
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-xl font-extrabold">Ask a Tutor</h2>
          <p className="mt-2 text-sm text-slate-600">Send a question about a subject or topic and follow replies in your private conversation.</p>
          <Link to="/academic-support" className="mt-4 inline-flex rounded-lg bg-ink px-4 py-2.5 font-semibold text-white">
            Open academic support
          </Link>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-xl font-extrabold">Contact Support</h2>
          <p className="mt-2 text-sm text-slate-600">Signed-in users can submit an enquiry to the administrator inbox, or open a direct email draft.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/contact" className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold">Open contact form</Link>
            <a href={`mailto:${CONTACT_EMAIL}`} className="self-center text-sm font-semibold underline">{CONTACT_EMAIL}</a>
          </div>
        </section>
      </div>

      <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
        <p className="text-sm font-bold uppercase tracking-wide text-teal">Quick answers</p>
        <h2 id="faq-heading" className="mt-1 text-2xl font-extrabold">Frequently asked questions</h2>
        <div className="mt-4 divide-y divide-slate-200">
          {FAQS.map(({ question, answer }) => (
            <details key={question} className="py-4">
              <summary className="cursor-pointer font-semibold">{question}</summary>
              <p className="mt-2 text-sm leading-6 text-slate-600">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
