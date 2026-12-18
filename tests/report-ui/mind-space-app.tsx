import { createRoot } from "react-dom/client";
import { MindSpace } from "../../src/components/mp/mind-space";
import { buildModel } from "../../src/lib/mindprint/model";
import { blankNote, type TrailNote } from "../../src/lib/mindprint/trail-notes";
import { sampleProfile } from "./intelligence-view-sample";
import "../../src/styles.css";

const notes: TrailNote[] = (
  [
    ["First role", "2018", "Joined as a project coordinator and learned the delivery process."],
    ["Promotion", "2020", "Promoted to Operations Director after leading a cost-reduction initiative."],
    ["Expansion review", "2023", "Reviewed regional expansion plans and changed course based on customer feedback."],
  ] as const
).map(([title, date, event], i) => ({
  ...blankNote,
  title, date, event,
  id: "mind_space_note_" + i,
  mindprintId: sampleProfile.id,
  updatedAt: "2026-01-01T00:00:00Z",
  kind: i % 2 ? "Life event" : "Decision",
  source: "Sample interview",
}));

function App() {
  const model = buildModel(sampleProfile);
  return (
    <div style={{ padding: 24 }}>
      <h1>Mind Space fixture</h1>
      <MindSpace mp={sampleProfile} model={model} notes={notes} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
