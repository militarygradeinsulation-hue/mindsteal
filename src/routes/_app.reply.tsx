import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { ImagePlus, Copy, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MessageResponse } from "@/components/ai-elements/message";

export const Route = createFileRoute("/_app/reply")({
  head: () => ({
    meta: [
      { title: "Reply in My Voice — MINDPRINT" },
      { name: "description", content: "Upload a screenshot or paste a message and get a reply drafted in your voice." },
      { property: "og:title", content: "Reply in My Voice — MINDPRINT" },
      { property: "og:description", content: "Draft replies in your own voice from any message or screenshot." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Reply,
});

function Reply() {
  const [text, setText] = useState("");
  const [goal, setGoal] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  function pick(f?: File) {
    if (!f) return;
    if (!f.type.startsWith("image/") || f.size > 5_000_000) { toast.error("Use a picture under 5 MB."); return; }
    const r = new FileReader();
    r.onload = () => setImage(String(r.result));
    r.readAsDataURL(f);
  }

  async function run() {
    setBusy(true); setOut("");
    try {
      const res = await fetch("/api/reply-draft", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, goal, image }) });
      if (!res.ok || !res.body) throw new Error((await res.text()) || "Could not draft a reply.");
      const reader = res.body.getReader(); const dec = new TextDecoder();
      for (;;) { const { done, value } = await reader.read(); if (done) break; setOut((o) => o + dec.decode(value, { stream: true })); }
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not draft a reply."); }
    setBusy(false);
  }

  return <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
    <div><p className="font-mono text-xs uppercase text-amber">Reply in my voice</p><h1 className="mt-1 font-display text-3xl">Got a message? Answer it like you.</h1></div>
    <div className="space-y-3 rounded-md border border-line bg-panel p-4" onPaste={(e) => pick(Array.from(e.clipboardData.files)[0])}>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="Paste the message you received (or paste a screenshot)…" className="w-full rounded-sm border border-line-strong bg-panel-2 p-3 text-sm outline-none focus:border-amber" />
      {image ? <div className="relative inline-block"><img src={image} alt="Uploaded message" className="max-h-60 rounded-sm border border-line" /><button onClick={() => setImage(null)} aria-label="Remove picture" className="absolute right-1 top-1 rounded-sm bg-panel p-1"><X className="size-4" /></button></div>
        : <Button variant="outline" onClick={() => file.current?.click()}><ImagePlus className="size-4" /> Upload picture</Button>}
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What do you want the reply to do? (optional)" className="w-full rounded-sm border border-line-strong bg-panel-2 p-3 text-sm outline-none focus:border-amber" />
      <Button onClick={run} disabled={busy || (!text.trim() && !image)} className="w-full">{busy ? "Drafting…" : "Draft my reply"}</Button>
    </div>
    {out && <div className="rounded-md border border-line bg-panel p-4"><div className="mb-2 flex justify-end"><Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(out); toast.success("Copied"); }}><Copy className="size-4" /> Copy</Button></div><MessageResponse>{out}</MessageResponse></div>}
  </div>;
}
