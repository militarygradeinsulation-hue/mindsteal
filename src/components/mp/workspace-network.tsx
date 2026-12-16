import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject, type CSSProperties } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { ArrowUpRight, AudioLines, Brain, Database, Network, Focus, Activity, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { useStore } from "@/lib/mindprint/store";
import { buildWorkspaceNetwork, networkRouteFocus, NETWORK_SECTIONS, type NetworkModule } from "@/lib/mindprint/workspace-network";
import "./workspace-network.css";

type DraftHandoff = { personId: string; text: string };
type Scope = { enabled: boolean; focus: string; setFocus: (id: string) => void; isOwner: boolean; draft: DraftHandoff | null; setDraft: (draft: DraftHandoff | null) => void };
const NetworkContext = createContext<Scope>({ enabled: false, focus: "", setFocus: () => {}, isOwner: false, draft: null, setDraft: () => {} });
export const useWorkspaceHandoff = () => useContext(NetworkContext);

/** In-memory focus follows explicit routes and persists while moving through the private app.
 * No new saved records, localStorage keys, server requests or AI sessions. */
export function WorkspaceNetworkProvider({ children, isOwner }: { children: ReactNode; isOwner: boolean }) {
  const path = useRouterState({ select: s => s.location.pathname });
  const search = useRouterState({ select: s => s.location.searchStr });
  const people = useStore(s => s.mindprints);
  const [remembered, setFocus] = useState("");
  const [draft, setDraft] = useState<DraftHandoff | null>(null);
  const seenRoute = useRef("");
  const routeId = networkRouteFocus(path, search);
  const valid = (id: string | undefined) => !!id && people.some(p => p.id === id && !p.demo);
  useEffect(() => {
    const key = path + search;
    if (routeId && valid(routeId) && seenRoute.current !== key) { setFocus(routeId); seenRoute.current = key; }
    else { if (!routeId) seenRoute.current = key; if (remembered && !valid(remembered)) setFocus(""); }
    if (draft && !valid(draft.personId)) setDraft(null);
  }, [path, search, people, routeId]);
  // Route focus is captured on navigation; a manual selection in the network
  // can explore someone else without immediately leaving the current page.
  const value = { enabled: true, focus: valid(remembered) ? remembered : "", setFocus, isOwner, draft, setDraft };
  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

type LauncherProps = {personId?: string; onNavigate?: () => void};
export function WorkspaceNetworkLauncher(props: LauncherProps = {}) {
  const { enabled } = useContext(NetworkContext);
  // The existing visual components also render standalone and in public report
  // test harnesses. Do not require a router or expose any vault tools there.
  return enabled ? <ConnectedNetworkLauncher {...props}/> : null;
}
function ConnectedNetworkLauncher({personId, onNavigate}: LauncherProps) {
  const [open, setOpen] = useState(false);
  const {setFocus} = useContext(NetworkContext);
  const location = useRouterState({ select: s => s.location });
  return <Dialog.Root open={open} onOpenChange={next => { if (next && personId) setFocus(personId); setOpen(next); }}>
    <Dialog.Trigger asChild><button type="button" className="ms-action shrink-0 gap-1.5 px-2 py-1.5 sm:px-3" title="Explore connected Mindprint tools" aria-label="Open intelligence network"><Network className="size-4" /><span className="hidden sm:inline">Network</span></button></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="mp-network-shade"/>
      <Dialog.Content className="mp-network-dialog">
        <Dialog.Title className="pr-9 text-lg font-semibold text-white">Intelligence network</Dialog.Title>
        <Dialog.Description className="mb-3 text-xs text-slate-300">Explore connected records and open tools in the same person context.</Dialog.Description>
        <Dialog.Close className="mp-network-close" aria-label="Close intelligence network"><X size={20}/></Dialog.Close>
        <WorkspaceNetwork onNavigate={href => {setOpen(false); if (href !== location.pathname + location.searchStr + (location.hash ? "#" + location.hash.replace(/^#/, "") : "")) onNavigate?.();}} />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

/** Motion depicts the selected route through the saved-data network. It does
 * not pretend that scans or AI jobs are currently running. Draw only while mounted. */
function NetworkPaths({ container, selected, active, modules }: { container: RefObject<HTMLDivElement | null>; selected: string; active: boolean; modules: NetworkModule[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const root = container.current, el = canvas.current;
    if (!root || !el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0, last = 0, width = 0, height = 0, dpr = 1;
    let paths: { x: number; y: number; x2: number; y2: number; color: string; chosen: boolean; live: boolean }[] = [];
    const measure = () => {
      const rect = root.getBoundingClientRect(), hub = root.querySelector<HTMLElement>("[data-net-hub]");
      if (!hub) return;
      width = rect.width; height = rect.height; dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.max(1, Math.round(width * dpr)); el.height = Math.max(1, Math.round(height * dpr));
      const h = hub.getBoundingClientRect(), x = h.left + h.width / 2 - rect.left, y = h.top + h.height / 2 - rect.top;
      paths = modules.flatMap(node => {
        const n = root.querySelector<HTMLElement>('[data-net-node="' + node.id + '"]');
        if (!n) return [];
        const r = n.getBoundingClientRect();
        return [{ x, y, x2:r.left + r.width/2 - rect.left, y2:r.top + r.height/2 - rect.top,
          color:NETWORK_SECTIONS.find(s=>s.id===node.section)!.color, chosen:selected===node.id, live:node.scope==="profile" && (node.count ?? 0)>0 }];
      });
      draw(0);
    };
    function draw(time: number) {
      if (!ctx) return;
      ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,width,height);
      for (const p of paths) {
        const mid = (p.x + p.x2)/2;
        ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.bezierCurveTo(mid,p.y,mid,p.y2,p.x2,p.y2);
        ctx.strokeStyle=p.color; ctx.globalAlpha=p.chosen ? .9 : p.live ? .32 : .12; ctx.lineWidth=p.chosen?2:1;
        ctx.setLineDash(p.live||p.chosen?[]:[3,7]); ctx.stroke(); ctx.setLineDash([]);
        if (active && !reduced.matches && p.chosen) {
          // A pulse on this workflow edge indicates the current selection.
          const t = (time/1900)%1, u = 1-t;
          const px=u*u*u*p.x+3*u*u*t*mid+3*u*t*t*mid+t*t*t*p.x2;
          const py=u*u*u*p.y+3*u*u*t*p.y+3*u*t*t*p.y2+t*t*t*p.y2;
          ctx.globalAlpha=.92; ctx.fillStyle=p.color; ctx.beginPath(); ctx.arc(px,py,3.4,0,Math.PI*2); ctx.fill();
        }
      }
      ctx.globalAlpha=1;
    }
    const tick = (time: number) => { if (!document.hidden && time - last > 40) { draw(time); last=time; } raf=requestAnimationFrame(tick); };
    const start = () => { cancelAnimationFrame(raf); if (active && !reduced.matches) raf=requestAnimationFrame(tick); else draw(0); };
    measure(); start();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null; observer?.observe(root);
    window.addEventListener("resize",measure); reduced.addEventListener("change",start);
    return () => { cancelAnimationFrame(raf); observer?.disconnect(); window.removeEventListener("resize",measure); reduced.removeEventListener("change",start); };
  }, [container, selected, active, modules]);
  return <canvas ref={canvas} aria-hidden="true" className="mp-network-paths" />;
}

export function WorkspaceNetwork({ onNavigate, onSelectProfile }: { onNavigate?: (href: string) => void; onSelectProfile?: (id: string) => void }) {
  const state = useStore(s => s);
  const { focus, setFocus, isOwner } = useContext(NetworkContext);
  const router = useRouter();
  const [selected, setSelected] = useState("mindprints");
  const [motion, setMotion] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const inspector = useRef<HTMLDivElement>(null);
  const { person, modules } = useMemo(() => buildWorkspaceNetwork(state, focus, isOwner), [state, focus, isOwner]);
  const people = useMemo(() => state.mindprints.filter(p => !p.demo).sort((a,b)=>a.subject.name.localeCompare(b.subject.name)), [state.mindprints]);
  const current = modules.find(m => m.id === selected) ?? modules[0];
  const section = NETWORK_SECTIONS.find(s=>s.id===current.section)!;
  const open = (href: string) => {
    // Only internally generated targets from the projection above. Use the
    // existing router so unsaved local changes are not discarded by reload.
    onNavigate?.(href);
    void router.navigate({ href });
  };
  const choose = (id:string) => { setFocus(id); onSelectProfile?.(id); };
  const cluster = (s: typeof NETWORK_SECTIONS[number]) => <div key={s.id} className={"mp-net-sector mp-net-"+s.id} style={{ "--sector":s.color } as CSSProperties}>
    <h3><i />{s.label}</h3>
    <div className="mp-net-nodes">{modules.filter(m=>m.section===s.id).map(node => <button key={node.id} data-net-node={node.id} type="button"
      className="mp-net-node" aria-pressed={current.id===node.id} onClick={()=>{setSelected(node.id); if(window.innerWidth<850) requestAnimationFrame(()=>inspector.current?.scrollIntoView({block:"nearest",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}));}}>
      <span className="mp-net-node-head"><span className={"mp-net-indicator "+((node.count??0)>0?"has-data":"")}/><strong>{node.label}</strong></span>
      <span className="mp-net-metric">{node.metric}</span><small>{node.scope==="profile"?"Selected profile":"Workspace"}</small>
    </button>)}</div>
  </div>;
  return <section className="mp-net no-print" aria-label="Connected Mindprint intelligence network">
    <div className="mp-net-toolbar"><div><h2><Network size={18}/> Connected intelligence</h2><p>Choose a profile, inspect a module, and follow its saved records.</p></div>
      <label><span>Focus</span><select aria-label="Network focus" value={person?.id ?? ""} onChange={e=>choose(e.target.value)}><option value="">Whole workspace</option>{people.map(p=><option key={p.id} value={p.id}>{p.subject.name}</option>)}</select></label>
      <button type="button" className="mp-net-motion" aria-pressed={motion} onClick={()=>setMotion(v=>!v)}><Activity size={15}/>{motion?"Motion on":"Motion off"}</button>
    </div>
    <div className="mp-net-map" ref={root}>
      <NetworkPaths container={root} modules={modules} selected={current.id} active={motion}/>
      {NETWORK_SECTIONS.map(cluster)}
      <div className="mp-net-hub" data-net-hub>
        <div className="mp-net-orbit" data-motion={motion}><div className="mp-net-orbit-ring"/><div className="mp-net-orbit-inner"><Brain size={44}/></div></div>
        <div className="mp-net-focus"><span><Focus size={13}/> {person?"FOCUSED MINDPRINT":"PRIVATE WORKSPACE"}</span><strong>{person?.subject.name ?? "Mindprint"}</strong><small>{person ? person.subject.company || person.subject.role : people.length + " saved profiles"}</small></div>
        {person && <button type="button" className="mp-net-hub-link" onClick={()=>open("/mindprints/"+encodeURIComponent(person.id))}>Open profile <ArrowUpRight size={14}/></button>}
      </div>
    </div>
    <div ref={inspector} className="mp-net-inspector" style={{"--sector":section.color} as CSSProperties}>
      <div className="mp-net-inspector-main"><div className="mp-net-inspector-scope"><Database size={14}/>{current.scope==="profile" ? person?.subject.name : "Workspace operation"}</div>
        <h3>{current.label}</h3><strong className="mp-net-detail-metric">{current.metric}</strong><p>{current.summary}</p>
        <button type="button" className="mp-net-open" onClick={()=>open(current.href)}>Open {current.label}<ArrowUpRight size={15}/></button>
      </div>
      <div className="mp-net-items">
        {current.items.length>0 ? <><h4>Open connected records / views</h4>{current.items.map((item,i)=><button key={item.href+":"+i} type="button" onClick={()=>open(item.href)}><span><strong>{item.label}</strong>{item.detail&&<small>{item.detail}</small>}</span><ArrowUpRight size={14}/></button>)}</> : <div className="mp-net-guide"><AudioLines size={18}/><p>{current.scope==="workspace"?"This is a workspace-level tool. Its data is not attributed to a selected person.": "Select Open to work with this profile in the original tool."}</p></div>}
      </div>
    </div>
    <p className="mp-net-caption">Lines show tool navigation and record membership, not personal relationships or live AI activity. Data is read from your saved workspace; this network makes no additional provider calls.</p>
  </section>;
}
