import { createFileRoute, Link } from "@tanstack/react-router";
import { MINDPRINT_PACKAGES } from "@/lib/mindprint/package-catalog";
import { Logo } from "@/components/mp/shell";
export const Route = createFileRoute("/plans")({
  head:()=>({meta:[{title:"Mindprint Plans | Evidence-Based Professional Intelligence"},{name:"description",content:"Compare Standard Mindprint and Assisted Intelligence plans."}]}),
  component:Plans
});
function Plans(){
  return <div className="min-h-screen bg-black text-white">
    <header className="flex items-center justify-between border-b border-white/15 px-6 py-5"><Logo/><Link to="/" className="text-sm text-[#e2a277] underline">Back to Mindprint</Link></header>
    <main className="mx-auto max-w-5xl px-5 py-16">
      <p className="font-mono text-xs tracking-[.2em] text-[#e2a277]">MINDPRINT / INTELLIGENCE PACKAGES</p>
      <h1 className="mt-4 text-4xl font-light">Understand the decision before it becomes expensive.</h1>
      <p className="mt-5 max-w-3xl text-sm leading-7 text-white/70">Evidence-based professional analysis, visible sources and a report you can question. These packages are being prepared for launch; payment is not enabled on this page.</p>
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {Object.values(MINDPRINT_PACKAGES).map(p=><section key={p.id} className="border border-[#74503b] bg-[#110d0a] p-7">
          <p className="font-mono text-xs uppercase tracking-widest text-[#e2a277]">{p.name}</p>
          <h2 className="mt-4 text-4xl font-light">${(p.priceCents/100).toFixed(0)} <span className="text-sm text-white/60">one time</span></h2>
          <p className="mt-3 text-sm text-white/65">{p.accessDays} days · Up to {p.questionLimit} AI questions</p>
          <ul className="mt-7 space-y-3 text-sm leading-6">{p.features.map(f=><li key={f} className="border-b border-white/10 pb-3">{f}</li>)}</ul>
          <p className="mt-6 border border-[#74503b] p-3 text-center text-xs text-[#e2a277]">Checkout coming soon — not accepting payments yet</p>
        </section>)}
      </div>
      <p className="mt-8 max-w-3xl text-xs leading-6 text-white/60">Mindprint evaluates available professional evidence and working-style hypotheses. It does not provide access to anyone's private thoughts or imply their endorsement. Assisted sessions require scheduling and confirmation.</p>
    </main>
  </div>;
}
