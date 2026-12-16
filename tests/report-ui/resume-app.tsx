import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {ResumeDesigner} from "../../src/components/mp/resume-designer";
import {DEMO_RESUME,DEFAULT_RESUME_APPEARANCE} from "../../src/lib/mindprint/resume-layouts";
import "../../src/styles.css";
function App(){
 const [appearance,setAppearance]=useState(DEFAULT_RESUME_APPEARANCE);
 const [text,setText]=useState(DEMO_RESUME);
 return <main className="mx-auto max-w-6xl p-4"><button onClick={()=>setText(DEMO_RESUME.replace("ACHIEVEMENTS",Array.from({length:12},(_,i)=>"Project Lead · Example "+i+" · 2015–2017\n• Coordinated delivery for an internal project and documented milestones.\n• Built weekly reports and reviewed the constraints.\n").join("\n")+"\nACHIEVEMENTS"))}>Long draft</button><ResumeDesigner text={text} appearance={appearance} onChange={setAppearance}/></main>;
}
createRoot(document.getElementById("root")!).render(<App/>);
