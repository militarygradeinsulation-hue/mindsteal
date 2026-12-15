import { SavedResearchFlowPanel, ResearchFlowPanel } from "../../src/components/mp/research-flow-panel";
import { intakeFlow } from "../../src/lib/mindprint/research-flow";
import { ProfileTools } from "../../src/components/mp/profile-tools";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { IntelligenceView } from "../../src/components/mp/intelligence-view";
import { sampleProfile, linkedReports } from "./intelligence-view-sample";
import "../../src/styles.css";
function App(){
  const [last,setLast]=useState("");
  const [showFlow,setShowFlow]=useState(false);
  const [pending,setPending]=useState(false);
  const [openRequest,setOpenRequest]=useState(0);
  return <div style={{padding:24}}><h1>Private profile fixture</h1><IntelligenceView openRequest={openRequest} mp={sampleProfile} linkedReports={linkedReports} onAction={action=>{setLast(action);return true;}}/><ProfileTools mp={sampleProfile}/><button onClick={()=>setShowFlow(v=>!v)}>{showFlow?"Hide research flow":"Show research flow"}</button>{showFlow&&<><button onClick={()=>setPending(v=>!v)}>{pending?"Show saved result":"Show pending research"}</button>{pending?<ResearchFlowPanel flow={intakeFlow({phase:"searching",name:sampleProfile.subject.name})}/>:<SavedResearchFlowPanel mp={sampleProfile} onBrain={()=>setLast("brain")} onEvidence={()=>setLast("evidence")} onWorkspace={()=>setOpenRequest(n=>n+1)}/>}</>}<p id="last-action">{last}</p></div>;
}
createRoot(document.getElementById("root")!).render(<App/>);