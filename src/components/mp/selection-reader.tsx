import { useEffect, useState } from "react";
import { Volume2, Square } from "lucide-react";

/** Highlight any text in the app and tap Listen to hear it with the device's own voice (nothing leaves the device). */
export function SelectionReader() {
  const [pos, setPos] = useState<{ x: number; y: number; text: string } | null>(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    let t: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const sel = window.getSelection();
        const text = sel?.toString().trim() ?? "";
        if (!sel || !text || sel.rangeCount === 0) return setPos(null);
        const r = sel.getRangeAt(0).getBoundingClientRect();
        if (!r.width && !r.height) return setPos(null);
        setPos({ x: Math.min(Math.max(r.left + r.width / 2, 60), window.innerWidth - 60), y: r.top > 56 ? r.top - 44 : r.bottom + 8, text: text.slice(0, 20000) });
      }, 150);
    };
    document.addEventListener("selectionchange", update);
    const hide = () => setPos(null);
    window.addEventListener("scroll", hide, true);
    return () => { document.removeEventListener("selectionchange", update); window.removeEventListener("scroll", hide, true); clearTimeout(t); };
  }, []);

  const speak = () => {
    if (!pos) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(pos.text);
    u.lang = "en-US";
    u.onend = u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(u);
  };
  const stop = () => { window.speechSynthesis.cancel(); setSpeaking(false); };

  return <>
    {pos && !speaking && <button
      onMouseDown={(e) => e.preventDefault()}
      onClick={speak}
      style={{ left: pos.x, top: pos.y }}
      className="no-print fixed z-[60] flex -translate-x-1/2 items-center gap-1.5 rounded-sm border border-amber bg-amber px-3 py-1.5 font-mono text-xs uppercase text-primary-foreground shadow-lg"
      aria-label="Read highlighted text aloud"
    ><Volume2 className="size-4" /> Listen</button>}
    {speaking && <button onClick={stop} className="no-print fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-1.5 rounded-sm border border-line-strong bg-panel px-3 py-2 font-mono text-xs uppercase text-foreground shadow-lg" aria-label="Stop reading"><Square className="size-3.5" /> Stop reading</button>}
  </>;
}
