import { ProfileTools } from "../../src/components/mp/profile-tools";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { IntelligenceView } from "../../src/components/mp/intelligence-view";
import { sampleProfile, linkedReports } from "./intelligence-view-sample";
import "../../src/styles.css";
function App(){
  const [last,setLast]=useState("");
  return <div style={{padding:24}}><h1>Private profile fixture</h1><IntelligenceView mp={sampleProfile} linkedReports={linkedReports} onAction={action=>{setLast(action);return true;}}/><ProfileTools mp={sampleProfile}/><p id="last-action">{last}</p></div>;
}
createRoot(document.getElementById("root")!).render(<App/>);