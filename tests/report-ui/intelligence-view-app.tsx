import { LifeTrail } from "../../src/components/mp/life-trail";
import {
  blankNote,
  mergeTrailNotes,
  type TrailNote,
} from "../../src/lib/mindprint/trail-notes";
const examples: TrailNote[] = [
  [
    "First design job",
    "2012",
    "Joined a small studio and worked directly with clients.",
  ],
  ["Changed teams", "2015", "Moved from product design to project delivery."],
  ["Opened a second office", "2018", "The studio launched a second location."],
  [
    "Reworked delivery",
    "2021",
    "Changed the delivery process to give customers a single point of contact.",
  ],
  [
    "Revised expansion plan",
    "2023",
    "Paused expansion to review costs and workload.",
  ],
  ["Started mentoring", "2025", "Began working with first time managers."],
].map(([title, date, event], i) => ({
  ...blankNote,
  title,
  date,
  event,
  id: "trail_case_" + i,
  mindprintId: "intelligence-view-fixture",
  updatedAt: "2025-11-03T00:00:00Z",
  kind: i % 2 ? "Life event" : "Decision",
  source: "Sample interview",
  ...(i === 4
    ? {
        link: "trail_case_2",
        reason: "The team needed time to train new staff.",
        connection: "Did the second office change the cost of expansion?",
        feeling: "I felt relieved when we slowed down.",
      }
    : {}),
}));
import {
  SavedResearchFlowPanel,
  ResearchFlowPanel,
} from "../../src/components/mp/research-flow-panel";
import { intakeFlow } from "../../src/lib/mindprint/research-flow";
import { ProfileTools } from "../../src/components/mp/profile-tools";
import { BrainCodeDossier } from "../../src/components/mp/brain-code-dossier";
import { buildBrainCodeReport } from "../../src/lib/mindprint/brain-code-report";
import { websiteReport } from "../../src/lib/mindprint/public-brain-code";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { IntelligenceView } from "../../src/components/mp/intelligence-view";
import { sampleProfile, linkedReports } from "./intelligence-view-sample";
import "../../src/styles.css";
function App() {
  const [websiteView,setWebsiteView]=useState(false);
  const [notes, setNotes] = useState([...examples,{...blankNote,id:"trail_self_fixture",mindprintId:sampleProfile.id,updatedAt:"2026-01-01T12:00:00Z",title:"Conversation statement",event:"I chose the plan because customer feedback mattered. I will test the alternatives.",source:"Self-reflection conversation",reflection:true}]);
  const [trail, requestTrail] = useState(0);
  const [last, setLast] = useState("");
  const [showFlow, setShowFlow] = useState(false);
  const [pending, setPending] = useState(false);
  const [openRequest, setOpenRequest] = useState(0);
  return (
    <div style={{ padding: 24 }}>
      <h1>Private profile fixture</h1>
      <IntelligenceView
        openRequest={openRequest}
        mp={sampleProfile}
        linkedReports={linkedReports}
        notes={notes}
        onSelfConversation={()=>setLast("self-reflection")}
        onRemoveReflection={id=>setNotes(old=>mergeTrailNotes(old,old.filter(n=>n.id===id).map(n=>({...n,deleted:true,updatedAt:"2026-01-02T00:00:00Z"}))))}
        onAction={(action) => {
          setLast(action);
          return true;
        }}
      />
      <ProfileTools mp={sampleProfile} />
      <LifeTrail
        mp={sampleProfile}
        notes={notes}
        request={trail}
        onSave={(n) => setNotes((old) => mergeTrailNotes(old, [n]))}
        onAsk={(q) => setLast(q)}
      />
      <button onClick={() => setShowFlow((v) => !v)}>
        {showFlow ? "Hide research flow" : "Show research flow"}
      </button>
      {showFlow && (
        <>
          <button onClick={() => setPending((v) => !v)}>
            {pending ? "Show saved result" : "Show pending research"}
          </button>
          {pending ? (
            <ResearchFlowPanel
              flow={intakeFlow({
                phase: "searching",
                name: sampleProfile.subject.name,
              })}
            />
          ) : (
            <SavedResearchFlowPanel
              mp={sampleProfile}
              onTrail={() => requestTrail((n) => n + 1)}
              onBrain={() => setLast("brain")}
              onEvidence={() => setLast("evidence")}
              onWorkspace={() => setOpenRequest((n) => n + 1)}
            />
          )}
        </>
      )}
      <p id="last-action">{last}</p>
      <button type="button" onClick={()=>setWebsiteView(v=>!v)}>Open website report fixture</button>
      {websiteView&&<div className="mp-bc-page"><BrainCodeDossier report={websiteReport(buildBrainCodeReport(sampleProfile,true,true),"1234567890abcdef1234567890abcdef")}/></div>}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
