import { lazy, Suspense, useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { publicBrainIllustration } from '@/lib/mindprint/brain-network/public-illustration';
import type { MindprintNode } from '@/lib/mindprint/brain-network/types';

const BrainCanvas = lazy(() => import('./brain-network/BrainCanvas').then(m => ({ default: m.BrainCanvas })));

export function HomepageBrain() {
  const [ready, setReady] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [paused, setPaused] = useState(false);
  const [selected, setSelected] = useState<MindprintNode | null>(null);
  const [reset, setReset] = useState(0);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    update(); preference.addEventListener('change', update);
    setReady(true);
    try {
      const context = document.createElement('canvas').getContext('webgl2');
      setWebgl(Boolean(context));
      context?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { setWebgl(false); }
    return () => preference.removeEventListener('change', update);
  }, []);
  return <section className="homepage-brain py-8 sm:py-12" aria-label="MINDPRINT interactive brain">
    <div className="flex flex-wrap items-end justify-between gap-3 px-4 sm:px-8">
      <div><h2 className="font-display text-2xl text-foreground sm:text-3xl">Pattern connections</h2>
        <p className="mt-2 max-w-xl text-xs leading-5 text-fg-dim">{publicBrainIllustration.subtitle}</p></div>
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" title={paused ? 'Resume rotation' : 'Pause rotation'} aria-label={paused ? 'Resume rotation' : 'Pause rotation'} aria-pressed={paused} disabled={reducedMotion} onClick={() => setPaused(p => !p)}>{paused ? <Play /> : <Pause />}</Button>
        <Button variant="ghost" size="icon" title="Reset brain view" aria-label="Reset brain view" onClick={() => { setSelected(null); setReset(n => n + 1); }}><RotateCcw /></Button>
      </div>
    </div>
    <div className="homepage-brain-scene relative h-[520px] w-full sm:h-[640px]">
      {ready && webgl && <Suspense fallback={<div className="p-8 text-sm text-fg-dim">Loading pattern connections…</div>}>
        <BrainCanvas profile={publicBrainIllustration} selectedNode={selected} onSelectNode={setSelected}
          activeCategory="All patterns" autoRotate={!reducedMotion && !paused} visualStyle="bw-stencil"
          resetCameraTrigger={reset} presentation reducedMotion={reducedMotion} />
      </Suspense>}
      {ready && !webgl && <div className="flex h-full flex-col items-center justify-center gap-5 px-6 text-center" role="region" aria-label="Pattern connections alternative view">
        <p className="max-w-md text-sm leading-6 text-fg-muted">Interactive 3D is unavailable on this device. Explore the main pattern areas instead.</p>
        <div className="flex max-w-xl flex-wrap justify-center gap-2">
          {publicBrainIllustration.nodes.filter(node => node.significance === 'Core' || node.significance === 'High').map(node => <Button key={node.id} variant="outline" onClick={() => setSelected(node)}>{node.label}</Button>)}
        </div>
      </div>}
    </div>
    {selected && <p aria-live="polite" className="px-4 text-sm leading-6 text-fg-muted sm:px-8"><strong className="text-foreground">{selected.label}</strong> · {selected.description}</p>}
  </section>;
}