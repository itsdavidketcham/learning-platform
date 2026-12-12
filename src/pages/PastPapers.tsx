import Crumbs from "../components/Crumbs";
import Empty from "../components/Empty";

export default function PastPapers() {
  return (
    <>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Past papers" }]} />
      <h1 className="text-3xl font-extrabold">Past paper centre</h1>
      <div className="mt-6">
        <Empty title="No past papers uploaded yet">
          Filtering by subject, grade, year, session and paper number, plus memorandums and topic questions, comes with the document system in Stage 3. Only real, uploaded papers will be listed here.
        </Empty>
      </div>
    </>
  );
}
