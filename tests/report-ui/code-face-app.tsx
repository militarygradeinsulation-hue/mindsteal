import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {CodeFacePanel,type AvatarReply} from "@/components/mp/code-face-panel";
function App(){
  const [busy,setBusy]=useState(false),[reply,setReply]=useState<AvatarReply|null>(null);
  return <main style={{width:"min(100%,560px)",background:"#080808",color:"white",margin:"auto"}}><CodeFacePanel name="Taylor Example" busy={busy} reply={reply}/>
    <button onClick={()=>setBusy(true)}>Start question</button><button onClick={()=>{setBusy(false);setReply({id:"reply-one",text:"First, consider the evidence. What is the next step?"})}}>Complete reply</button>
  </main>;
}
createRoot(document.getElementById("root")!).render(<App/>);