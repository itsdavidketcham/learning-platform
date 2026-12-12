export default function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-slate-600">
      <p className="font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm">{children}</p>
    </div>
  );
}
