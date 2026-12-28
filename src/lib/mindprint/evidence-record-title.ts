// Display-only English headings for extracted passages. Never rewrite the quote,
 // tokenize arbitrary source words into headings, or claim a full translation.
 // Labels name a topic present in the source rather than an inferred trait.
type PassageTitleInput = { text:string; topic:string; relation?:string; number:number };
const TOPIC_LABELS = new Set(["Strategy","Decisions","Execution","Leadership","Priorities","Communication","Collaboration","Change","Learning","Risk context","Trust context","Professional focus","Language","Business context","Documented work"]);
const CUES: readonly [string,readonly string[]][] = [
  ["Team & leadership",["team","teams","leadership","leader","leaders","equipe","equipes","equipa","equipas","equipo","equipos","lideranca","liderazgo","lider","lideres","liderando"]],
  ["Projects & delivery",["project","projects","delivery","deliveries","projeto","projetos","proyecto","proyectos","obra","obras","entrega","entregas"]],
  ["Tasks & execution",["task","tasks","execution","execute","executed","tarefa","tarefas","tareas","tarea","execucao","ejecucion","executa","executar","ejecuta","ejecutar"]],
  ["Process & workflow",["process","processes","workflow","workflows","processo","processos","processamento","proceso","procesos","procesamiento"]],
  ["Software & systems",["software","system","systems","sistema","sistemas","automation","automacao","automatizacion"]],
  ["Ownership & responsibility",["owner","owners","ownership","responsibility","responsibilities","dono","donos","responsabilidade","responsabilidades","responsabilidad","responsable"]],
  ["Planning & goals",["plan","planning","goals","roadmap","planejamento","planeamento","planejar","planificacion","metas","objetivo","objetivos"]],
  ["Results & measurement",["results","metrics","measurement","resultado","resultados","metricas","medicao","medicion"]],
  ["Risk & issues",["risk","risks","failure","failures","issue","issues","risco","riscos","falha","falhas","falhou","fallo","fallos","riesgo","riesgos"]],
];
export function passageTitle({text,topic,relation,number}:PassageTitleInput):string {
  const words = new Set((text.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]));
  let label=TOPIC_LABELS.has(topic)?topic+" record":"Evidence record";
  if(relation==="stated reason") label="Stated reason";
  else if(relation==="stated purpose") label="Stated purpose";
  else {
    let score=0;
    for(const [name,cues] of CUES){
      const matched=cues.reduce((n,w)=>n+Number(words.has(w)),0);
      if(matched>score){score=matched;label=name;}
    }
  }
  return label+" · "+String(number).padStart(2,"0");
}
