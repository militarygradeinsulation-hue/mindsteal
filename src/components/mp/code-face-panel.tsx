import { useEffect, useRef, useState } from "react";
import { drawCodeFace, loadCodePortrait, type PhotoField } from "./code-face-engine";
import { expressionFor, speechChunks, type FaceState } from "./code-face-model";
import "./code-face-panel.css";

export type AvatarReply = { id:string; text:string };
export function CodeFacePanel({ name, photoUrl, busy, reply }: { name:string; photoUrl?:string; busy:boolean; reply:AvatarReply|null }) {
  const [show,setShow]=useState(true),[large,setLarge]=useState(false),[photoMode,setPhotoMode]=useState(false);
  const [photo,setPhoto]=useState<PhotoField|null>(null),[photoStatus,setPhotoStatus]=useState("");
  const [voices,setVoices]=useState<SpeechSynthesisVoice[]>([]),[voiceId,setVoiceId]=useState("");
  const [auto,setAuto]=useState(false),[speaking,setSpeaking]=useState(false),[speechNotice,setSpeechNotice]=useState("");
  const [motion,setMotion]=useState(true);
  const canvas=useRef<HTMLCanvasElement>(null);
  const pointer=useRef({x:0,y:0}),wordAt=useRef(0),utterance=useRef<SpeechSynthesisUtterance|null>(null),speechId=useRef(0),seen=useRef<string|null>(null);
  const alive=useRef(true);
  const state:FaceState=busy?"processing":speaking?"speaking":reply?"ready":"idle";
  const expression=expressionFor(state,reply?.text??"");
  const visual=useRef({state,expression,photo,motion});visual.current={state,expression,photo,motion};
  useEffect(()=>{
    alive.current=true;
    if(typeof window==="undefined"||!("speechSynthesis" in window))return ()=>{alive.current=false};
    const api=window.speechSynthesis;
    const refresh=()=>{
      // Remote browser voices are excluded: do not send dialogue to an external speech provider.
      const local=api.getVoices().filter(v=>v.localService===true&&/^en(?:-|$)/i.test(v.lang));
      setVoices(local);
      setVoiceId(id=>local.some(v=>v.voiceURI===id)?id:(local.find(v=>v.lang.toLowerCase().startsWith("en")&&v.default)??local.find(v=>v.lang.toLowerCase().startsWith("en"))??local[0])?.voiceURI??"");
    };
    refresh();api.addEventListener("voiceschanged",refresh);
    return ()=>{alive.current=false;api.removeEventListener("voiceschanged",refresh);speechId.current++;if(utterance.current){api.cancel();utterance.current=null}};
  },[]);
  useEffect(()=>{
    if(!photoMode||!photoUrl){setPhoto(null);setPhotoStatus("");return}
    const abort=new AbortController();
    setPhoto(null);setPhotoStatus("Loading saved portrait locally…");
    void loadCodePortrait(photoUrl,abort.signal,field=>{if(!abort.signal.aborted){setPhoto(field);setPhotoStatus(field.eyes.length?"Photo aligned · animated landmarks":"Photo glyphs · static features");}})
      .catch(()=>{if(!abort.signal.aborted)setPhotoStatus("Photo could not be read in this browser. Using the code face.")});
    return ()=>abort.abort();
  },[photoMode,photoUrl]);
  useEffect(()=>{
    if(!show||!canvas.current)return;
    const node=canvas.current,ctx=node.getContext("2d");if(!ctx)return;
    const prefer=window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame=0,last=-Infinity,base=performance.now();
    function draw(now:number){
      frame=requestAnimationFrame(draw);
      if(document.hidden||now-last<40)return;
      last=now;const v=visual.current;
      drawCodeFace(ctx!,Math.max(0,(now-base)/1000),v.state,v.expression,Math.max(0,(now-wordAt.current)/1000),v.photo,pointer.current,prefer.matches||!v.motion);
    }
    frame=requestAnimationFrame(draw);
    return ()=>cancelAnimationFrame(frame);
  },[show]);
  function stopSpeech() {
    speechId.current++;
    if(utterance.current&&typeof window!=="undefined"&&"speechSynthesis" in window)window.speechSynthesis.cancel();
    utterance.current=null;setSpeaking(false);
  }
  function play(target:AvatarReply|null){
    if(!target||busy||typeof window==="undefined"||!("speechSynthesis" in window))return;
    const selectedVoice=voices.find(v=>v.voiceURI===voiceId);
    if(!selectedVoice){setSpeechNotice("A local device voice is not available.");return}
    const voice:SpeechSynthesisVoice=selectedVoice;
    const chunks=speechChunks(target.text);
    if(!chunks.length)return;
    stopSpeech();
    // Never interrupt a separate feature's read-aloud.
    if(window.speechSynthesis.speaking||window.speechSynthesis.pending){setSpeechNotice("Another read-aloud is active. Stop it before playing this reply.");return}
    const token=++speechId.current;let index=0;
    setSpeechNotice("Starting synthetic voice…");
    function next(){
      if(!alive.current||token!==speechId.current)return;
      if(index>=chunks.length){utterance.current=null;setSpeaking(false);setSpeechNotice("Playback complete.");return}
      const u=new SpeechSynthesisUtterance(chunks[index++]);
      u.voice=voice;u.lang=voice.lang;u.rate=.97;u.pitch=1;
      utterance.current=u;
      u.onstart=()=>{if(token!==speechId.current)return;wordAt.current=performance.now();setSpeaking(true);setSpeechNotice("Synthetic device voice · speaking")};
      u.onboundary=()=>{if(token===speechId.current)wordAt.current=performance.now()};
      u.onend=()=>{if(token===speechId.current)next()};
      u.onerror=()=>{if(token!==speechId.current)return;utterance.current=null;setSpeaking(false);setSpeechNotice("Playback was interrupted or unavailable. Tap Speak reply to retry.");};
      try{window.speechSynthesis.speak(u)}catch{utterance.current=null;setSpeaking(false);setSpeechNotice("Voice playback is not available.")}
    }
    next();
  }
  useEffect(()=>{
    if(busy){stopSpeech();return}
    if(!reply||seen.current===reply.id)return;
    seen.current=reply.id;
    if(auto&&show)play(reply);
  // Each completed reply is processed once; changing voice/auto never replays history.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[busy,reply?.id,auto,show]);
  function toggleFace(){if(show){stopSpeech();setAuto(false)}setShow(v=>!v)}
  return <section className="mp-codeface" aria-label="Mindprint code face">
    <div className="mp-codeface-head"><div><strong>CODE FACE</strong><span>AI simulation · {name}</span></div><span className="mp-codeface-state" data-live={state==="processing"||state==="speaking"}><i/>{state.toUpperCase()}</span><button type="button" onClick={toggleFace} aria-expanded={show}>{show?"Hide face":"Show face"}</button></div>
    {show&&<>
      <div className={"mp-codeface-stage"+(large?" is-large":"")} data-testid="code-face-stage">
        <canvas ref={canvas} width={520} height={300} role="img" aria-label="Animated binary face, synthetic representation" data-testid="code-face-canvas"
          onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();pointer.current={x:Math.max(-1,Math.min(1,2*(e.clientX-r.left)/r.width-1)),y:Math.max(-1,Math.min(1,2*(e.clientY-r.top)/r.height-1))};}}
          onPointerLeave={()=>{pointer.current={x:0,y:0}}}/>
        <div className="mp-codeface-tools">
          <span>{photoMode&&photo?"SAVED PORTRAIT":"PROCEDURAL"}</span>
          <button type="button" aria-pressed={photoMode} disabled={!photoUrl} onClick={()=>setPhotoMode(v=>!v)}>{photoMode?"Code model":"Use saved portrait"}</button>
          <button type="button" aria-pressed={large} onClick={()=>setLarge(v=>!v)}>{large?"Compact":"Enlarge"}</button>
          <button type="button" aria-pressed={motion} onClick={()=>setMotion(v=>!v)}>{motion?"Pause motion":"Resume motion"}</button>
        </div>
      </div>
      {photoStatus&&<p className="mp-codeface-note" role="status">{photoStatus}</p>}
      <div className="mp-codeface-voice">
        <label><span>DEVICE VOICE</span><select aria-label="Synthetic device voice" value={voiceId} disabled={speaking||!voices.length} onChange={e=>setVoiceId(e.target.value)}>
          {!voices.length&&<option value="">No local English voice</option>}{voices.map(v=><option value={v.voiceURI} key={v.voiceURI}>{v.name} · {v.lang}</option>)}
        </select></label>
        <button type="button" onClick={()=>speaking||utterance.current?stopSpeech():play(reply)} disabled={(!reply||busy||!voiceId)&&!speaking} aria-label={speaking?"Stop voice":"Speak reply"}>{speaking?"Stop voice":"Speak reply"}</button>
        <button type="button" aria-pressed={auto} disabled={!voiceId} onClick={()=>{setAuto(v=>!v);if(auto)stopSpeech();}}>{auto?"Auto voice ON":"Auto voice OFF"}</button>
      </div>
      {speechNotice&&<p className="mp-codeface-note" role="status">{speechNotice}</p>}
      <p className="mp-codeface-disclosure">Generated expressions and synthetic voice, not the person's actual voice, emotions or participation. Audio is optional and played by your device.</p>
    </>}
  </section>;
}
