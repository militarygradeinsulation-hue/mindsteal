import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, CheckCircle2, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { submitQualifiedInterest } from "@/lib/mindprint/qualification.functions";
import { siteVisitor, track } from "@/lib/mindprint/site-tracker";

const requirements = [
  { title: "$5M to $25M in revenue", description: "A company that can write the checks and act on what we find.", noTitle: "Do you want help getting there?", noMessage: "Only a few are truly willing to pay the price for what it takes." },
  { title: "Active CRM, sales and marketing", description: "You have a CRM and active sales and marketing operations. There must be a real system to investigate.", noTitle: "Why not?", noMessage: "Not using a CRM is a terrible decision." },
  { title: "Trust issues with agencies and consultants", description: "You are tired of promises without evidence and want to verify the findings yourself.", noTitle: "Denial is a terrible thing.", noMessage: "We’re not interested." },
] as const;

export function QualificationCheck() {
  const [answers, setAnswers] = useState<(boolean | null)[]>([null, null, null]);
  const [deniedRequirement, setDeniedRequirement] = useState<number | null>(null);
  const denial = deniedRequirement === null ? null : requirements[deniedRequirement];
  const [fullName, setFullName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const submitInterest = useServerFn(submitQualifiedInterest);
  const qualified = answers.every(answer => answer === true);

  function answer(index: number, yes: boolean) {
    setAnswers(current => current.map((item, i) => i === index ? yes : item));
    track("qualify", "Requirement " + (index + 1) + ": " + (yes ? "yes" : "no"));
    if (!yes) setDeniedRequirement(index);
  }
  function tryAgain() {
    setAnswers([null, null, null]);
    setDeniedRequirement(null);
    setSubmitted(false);
    setError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!qualified || !consent || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await submitInterest({ data: {
        fullName, company, email, phone, role, consent: true,
        qualification: [true, true, true], website, visitor: siteVisitor()?.visitor,
      } });
      if (result.ok) setSubmitted(true);
      else setError("We could not record your inquiry. Try again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="mt-7">
    <div className="grid gap-4 md:grid-cols-3">
      {requirements.map((item, index) => <fieldset key={item.title} className="mp-glass-card flex min-w-0 flex-col p-5 sm:p-6">
        <legend className="sr-only">{item.title}</legend>
        <span className="font-mono text-xs font-bold tracking-widest text-[#e6ad86]">REQUIREMENT / {String(index + 1).padStart(2, "0")}</span>
        <h3 className="mt-4 text-lg font-semibold leading-snug text-white">{item.title}</h3>
        <p className="mt-3 flex-1 text-sm leading-6 text-white/70">{item.description}</p>
        <div className="mt-5 grid grid-cols-2 gap-2" aria-label={item.title + " qualification answer"}>
          {[true, false].map(value => <button key={String(value)} type="button" aria-pressed={answers[index] === value}
            className={`min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${answers[index] === value ? value ? "border-emerald-400 bg-emerald-500/15 text-emerald-200" : "border-red-400 bg-red-500/15 text-red-200" : "border-white/25 text-white hover:border-[#d39266]"}`}
            onClick={() => answer(index, value)}>{value ? "Yes" : "No"}</button>)}
        </div>
      </fieldset>)}
    </div>
    {qualified && <div className="mt-5 rounded-xl border border-[#d39266]/60 bg-[#d39266]/10 p-5 sm:p-7" aria-live="polite">
      <div className="flex items-center gap-3"><CheckCircle2 className="h-6 w-6 text-emerald-400" /><h3 className="text-xl font-bold text-white">Good job. You qualify for our attention.</h3></div>
      {submitted ? <p role="status" className="mt-4 text-sm text-white/80">Your contact information has been received. We will review your request.</p> : <>
        <p className="mt-3 text-sm leading-6 text-white/75">Leave your details so we can review your company and contact you directly.</p>
        <form onSubmit={event => void submit(event)} className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-white/80">Full name *<input required minLength={2} maxLength={120} value={fullName} onChange={e => setFullName(e.target.value)} autoComplete="name" className="mt-1 w-full rounded-md border border-white/30 bg-black/40 p-3 text-base text-white" /></label>
          <label className="text-xs text-white/80">Company *<input required minLength={2} maxLength={160} value={company} onChange={e => setCompany(e.target.value)} autoComplete="organization" className="mt-1 w-full rounded-md border border-white/30 bg-black/40 p-3 text-base text-white" /></label>
          <label className="text-xs text-white/80">Work email *<input required type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className="mt-1 w-full rounded-md border border-white/30 bg-black/40 p-3 text-base text-white" /></label>
          <label className="text-xs text-white/80">Phone<input type="tel" maxLength={60} value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" className="mt-1 w-full rounded-md border border-white/30 bg-black/40 p-3 text-base text-white" /></label>
          <label className="text-xs text-white/80 sm:col-span-2">Role / title<input maxLength={120} value={role} onChange={e => setRole(e.target.value)} autoComplete="organization-title" className="mt-1 w-full rounded-md border border-white/30 bg-black/40 p-3 text-base text-white" /></label>
          <input className="absolute -left-[9999px]" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={website} onChange={e => setWebsite(e.target.value)} />
          <label className="flex items-start gap-3 text-xs leading-5 text-white/75 sm:col-span-2"><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1" />I agree to be contacted about my request. My information is used for this inquiry.</label>
          {error && <p role="alert" className="text-sm text-red-300 sm:col-span-2">{error}</p>}
          <button type="submit" disabled={busy} className="mp-glass-primary flex min-h-12 items-center justify-center gap-2 px-5 py-3 text-sm font-bold disabled:opacity-50 sm:col-span-2">{busy ? "Submitting…" : "Submit my details"} <ArrowRight size={16} /></button>
        </form>
      </>}
    </div>}
    <p className="mt-4 text-xs leading-5 text-white/55">One free look at the report previews before deciding on a paid intelligence package.</p>
    <Dialog open={denial !== null} onOpenChange={open => { if (!open) setDeniedRequirement(null); }}>
      <DialogContent className="w-full max-w-md rounded-2xl border border-[#d39266]/60 bg-[#151923] p-6 text-center shadow-2xl sm:p-8">
        <DialogTitle className="text-2xl font-bold text-white">{denial?.noTitle}</DialogTitle>
        <DialogDescription className="mt-4 text-lg font-semibold text-white/85">{denial?.noMessage}</DialogDescription>
        <button type="button" onClick={tryAgain} className="mp-glass-primary mt-7 inline-flex min-h-12 items-center justify-center gap-2 px-6 py-3 text-sm font-bold"><RotateCcw size={16} /> Try again?</button>
      </DialogContent>
    </Dialog>
  </div>;
}
