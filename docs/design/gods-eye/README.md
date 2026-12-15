# MindPrint × God's Eye View: mockup source

This folder holds the exact source of the three God's Eye mockup screens, as built in the Claude design canvas on Dec 15, 2026. The subject (Dana Whitfield, Northline Freight) and every number are fictional sample data.

| File | Screen | What it does |
| --- | --- | --- |
| `Boot.dc.html` | 1 · Identity lock (3D scan) | 23 search lanes fire. Fragments stream in. Namesakes and broker pages are cut. The identity locks, and the evidence wires into a particle brain. You can scrub the 5 phases, play them at 1×, 2× or 4×, and replay them. |
| `Main.dc.html` | 2 · Brain view (3D) | A 3D brain with labelled synapses. Clicking a synapse locks it and shows its quote, citations, how to use it and what it fires with. It also has FLIR, NVG, DTI, CRT and NOIR modes, a slice plane, an "Ask the mind" firing path, an EEG evidence timeline, the 23 lanes, and calibration. |
| `Cockpit.dc.html` | 3 · Meeting rehearsal (3D) | You build a 5-part talk track, or let the brain build it. A conviction "flight" over terrain predicts where she stops listening. The screen then shows her objections and their fixes, the questions she will ask, what to bring, and a meeting brief you can copy. |
| `canvas.json` | Canvas layout | Board sizes and order (1440×810, 1440×1040, 1440×900). |
| `support.js` | Standalone runtime | Runs the screens outside the design canvas (see below). It is not part of the canvas output. |

## Run the screens

Serve this folder and open any screen. The links between screens work.

```bash
cd docs/design/gods-eye
python3 -m http.server 8765
# open http://localhost:8765/Main.dc.html
# a mode preset: http://localhost:8765/Main.dc.html?mode=flir   (normal|flir|nvg|dti|crt|noir)
```

A server is necessary because browsers block scripts on `file://` pages. Fonts load from Google Fonts.

## How the source is built

Each `.dc.html` file has three parts:

1. **`<x-dc>` template.** This is plain HTML with `{{path}}` bindings in text and attributes, `<sc-for list="{{items}}" as="item">` loops, `<sc-if value="{{flag}}">` blocks, `on<Event>="{{handler}}"` and `ref="{{setCanvas}}"`. `<helmet>` holds the fonts and CSS.
2. **`<script type="text/x-dc" data-dc-script>`.** This script has plain-JS helpers (signed-distance brain, point sampling, seeded random) and one `class Component extends DCLogic`. The class works like a small React class component: it has `state` and `setState`, `componentDidMount` and `componentWillUnmount` (they start and stop the `requestAnimationFrame` loop), and `renderVals()`, which returns the values that the template binds.
3. **Canvas rendering.** All 3D is software-projected on a 2D canvas (no WebGL). The brain is a particle shell sampled from a signed-distance field built from smooth-unioned ellipsoids (`gevParts` / `gevSdf` / `gevBrain`), with rim light, fold grooves and a bloom pass.

`support.js` implements this template model (bindings, loops, conditionals, events, refs, props from `data-props` and URL query) so that the files run unchanged.

## Porting into the app

The rendering code is framework-free, so it moves into React with very few changes:

- **State and handlers.** Move `this.state` and the handlers into `useState` or `useRef`. Copy each `renderVals()` field into JSX as it is.
- **Animation loop.** Move `componentDidMount` / `componentWillUnmount` into one `useEffect`. Keep the frame loop in a ref, not in React state, as `research-flow-panel.tsx` and `evidence-brain.tsx` already do.
- **Helpers.** Copy `gev*` into `src/lib/mindprint/` as a module. The brain shell matches the `parts()` shell already used by `research-flow-panel.tsx` (same axes: +x front, +y up, z side) and the zones in `brain-zones.ts`. Thus you can place nodes with `zonePoint()` and light them with `zonesFor()`.
- **Data.** Replace the sample arrays with live Mindprint data:

| Mockup data | Live source |
| --- | --- |
| Boot lanes and phases | `researchFlow` / `savedResearchFlow()` |
| Main synapses, quotes and cites | dossier hypotheses and `buildIntelligenceScene()` records |
| Main calibration | `learning.ts` outcomes |
| Main EEG timeline | Life Trail rows (`buildLifeTrail()`, `chartDate()`) |
| Cockpit objections and asks | cited hypotheses with their `prediction` |

- **Where each screen fits.**
  - Boot goes beside the Research Flow playback (`research-flow-panel.tsx`).
  - Main goes into the intelligence brain (`evidence-brain.tsx`, `intelligence-view.tsx`).
  - Cockpit goes into the Life Trail "Rehearse" mode (`life-trail.tsx`) or the investigation desk.

The facts-only rules in `AGENTS.md` still apply when you wire real data. Every trait shown needs a verbatim quote from an identity-bound source. Broker or contact data is never shown. The brain regions are labelled illustrative.
