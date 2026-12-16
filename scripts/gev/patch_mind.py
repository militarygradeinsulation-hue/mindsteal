"""Regenerate the live Omni View mind screens in public/gev from the design mockups.

Run from the repo root:  python3 scripts/gev/patch_mind.py

Each page keeps the mockup's sample data only as a fallback for opening the file
directly. Inside the gated app, window.__MP_LIVE carries the person's own data
(src/lib/mindprint/godseye-mind.ts) and replaces every sample array. A screen with
no data for this person shows an opaque notice, never the sample. Pages write back
to the shared learning loop with window.__mpLog (public/gev/support.js).
"""
import re

D = "docs/design/gods-eye/"
NAV_RE = re.compile(r"<nav style=\"display:flex;gap:[0-9]+px;font-size:10px;letter-spacing:[.0-9]+em\" aria-label=\"Screens\">.*?</nav>\n", re.S)


def load(name):
    s = open(D + name).read()
    i = s.index('<script type="text/x-dc"')
    return s[:i], s[i:]


class P:
    def __init__(self, name):
        self.m, self.s = load(name)

    def rm(self, a, b, n=1):
        c = self.m.count(a)
        assert c == n, ("markup", a[:70], c)
        self.m = self.m.replace(a, b)

    def rs(self, a, b, n=1):
        c = self.s.count(a)
        assert c == n, ("script", a[:70], c)
        self.s = self.s.replace(a, b)

    def chrome(self, aria):
        # The app shows its own screen tabs; a page link inside the frame would skip the handshake.
        self.m, k = NAV_RE.subn("", self.m)
        assert k == 1, "nav"
        self.m = re.sub(r'aria-label="[^"]*" (onPointerDown|style="position:absolute;inset:0)', lambda mm: 'aria-label="' + aria + '" ' + mm.group(1), self.m, count=1)

    def notice(self, key, title, body, rebuild=False, go=None):
        # Opaque, so no sample data shows behind it.
        block = ('<sc-if value="{{noData}}" hint-placeholder-val="{{ false }}"><div style="position:absolute;inset:0;z-index:20;background:#020407;display:flex;align-items:center;justify-content:center;padding:40px">'
                 '<div style="max-width:520px;text-align:center;display:flex;flex-direction:column;gap:10px"><div style="font-size:11px;letter-spacing:.2em;color:#ffb300">' + title + '</div>'
                 '<div style="font-family:Inter,sans-serif;font-size:15px;color:#e8fbff;line-height:1.5">' + body + '</div>'
                 + ('<button onClick="{{goNow}}" style="align-self:center;margin-top:8px;min-height:48px;padding:0 20px;border:1px solid #36dcff;background:rgba(54,220,255,.1);color:#36dcff;font:inherit;font-family:\'JetBrains Mono\',monospace;font-size:11px;letter-spacing:.16em;cursor:pointer">' + go[0] + '</button>' if go else '')
                 + ('<button onClick="{{rebuildNow}}" style="align-self:center;margin-top:8px;min-height:48px;padding:0 20px;border:1px solid #ffb300;background:rgba(255,179,0,.12);color:#ffb300;font:inherit;font-family:\'JetBrains Mono\',monospace;font-size:11px;letter-spacing:.16em;cursor:pointer">{{rebuildText}}</button>' if rebuild else '')
                 + '</div></div></sc-if>\n</div>\n</x-dc>')
        self.rm("</div>\n</x-dc>", block)
        self.rs("renderVals() {\nvar self = this", "renderVals() {\nvar noData = !!(window.__MP_LIVE && window.__MP_LIVE.name) && !window.__MP_LIVE." + key + ";\nvar self = this")
        self.s = re.sub(r"\nreturn \{\n", "\nreturn {\n noData: noData,\n rebuildText: self.__rebuilding ? 'REBUILDING… THIS TAKES ABOUT A MINUTE' : 'REBUILD ANALYSIS NOW',\n goNow: function () { if (window.__mpLog) window.__mpLog({ action: 'open', view: '" + (go[1] if go else "") + "' }); },\n rebuildNow: function () { if (self.__rebuilding || !window.__mpLog) return; self.__rebuilding = true; window.__mpLog({ action: 'rebuild' }); self.setState({}); },\n", self.s, count=1)

    def pronouns(self):
        t = self.m
        for a, b in [("SHE THINKS", "THEY THINK"), ("SHE SHOWS", "THEY SHOW"), ("SHE WANTS", "THEY WANT"), ("HOW SHE", "HOW THEY"), ("she chose", "they chose"),
                     ("What she really says", "What they really say"), ("HER ", "THEIR "), ("her ", "their "), ("Her ", "Their "), (" she ", " they "),
                     ("WITH HER", "WITH THEM"), ("TOWARD HER", "TOWARD THEM")]:
            t = t.replace(a, b)
        self.m = t

    def save(self, out):
        bad = re.findall(r".{30}(?:Dana|DANA|Whitfield|Northline|NORTHLINE|\bshe\b|\bShe\b|\bSHE\b).{20}", self.m)
        assert not bad, (out, bad[:4])
        open("public/gev/" + out, "w").write(self.m + self.s)
        print(out, "ok")


LV = "window.__MP_LIVE"

# ---------------- ARC ----------------
p = P("Arc.dc.html")
p.chrome("Life arc as a 3D spiral. Each turn is a recorded year. Beads are dated records placed in the year they happened or were said. Threads join records that say the same thing years apart. Drag to turn the spiral, click a bead to read it.")
p.rm("LIFE ARC · 18 YEARS OF ONE MIND, WOUND INTO A SPIRAL", "LIFE ARC · EVERY DATED RECORD, WOUND INTO A SPIRAL")
p.rm('<div style="font-size:18px;font-weight:600;color:#e8fbff;margin-top:6px">DANA WHITFIELD</div>', '<div style="font-size:18px;font-weight:600;color:#e8fbff;margin-top:6px">{{subj}}</div>')
p.rm('<div style="font-size:10px;letter-spacing:.14em;color:#9cc4d4;margin-top:3px">VP OPERATIONS · NORTHLINE</div>', '<div style="font-size:10px;letter-spacing:.14em;color:#9cc4d4;margin-top:3px">{{role}}</div>')
i = p.m.index('<div style="font-size:10px;letter-spacing:.2em;color:#36dcff;margin-top:4px">BELIEF DRIFT')
j = p.m.index("Amber tick: the year on the dial.</div>") + len("Amber tick: the year on the dial.</div>")
p.m = p.m[:i] + '<sc-if value="{{hasDrift}}" hint-placeholder-val="{{ true }}">' + p.m[i:j] + "</sc-if>" + p.m[j:]
p.rm('min="2008" max="2026"', 'min="{{y0}}" max="{{y1}}"')
p.rm("HELD 10Y+", "HELD 3Y+")
p.pronouns()
p.rs("function arcEra(y)", """var ARC_LIVE = window.__MP_LIVE && window.__MP_LIVE.arc;
if (ARC_LIVE) { ARC_Y0 = ARC_LIVE.y0; ARC_Y1 = ARC_LIVE.y1; ARC_ERAS = ARC_LIVE.eras; ARC_REC = ARC_LIVE.rec; ARC_THR = ARC_LIVE.thr; ARC_DRIFT = []; }
var ARC_SPAN = Math.max(4, ARC_Y1 - ARC_Y0);
function arcEra(y)""")
p.rs("function arcAng(t) { return (t - ARC_Y0) * 1.05; }", "function arcAng(t) { return (t - ARC_Y0) * 1.05 * 18 / ARC_SPAN; }")
p.rs("function arcH(t) { return (t - 2017) * 0.6; }", "function arcH(t) { return (t - (ARC_Y0 + ARC_Y1) / 2) * 10.8 / ARC_SPAN; }")
p.rs("function arcData(t) {", "function arcData(t) { if (!ARC_DRIFT.length) return 50;")
p.rs("this.state = { year: 2026, sel: 14,", "this.state = { year: ARC_Y1, sel: Math.max(0, ARC_REC.length - 1),")
p.rs("drag: null, cur: 2026,", "drag: null, cur: ARC_Y1,")
p.rs("// drift ribbon (inner)\nvar N = 380, pts = [];", "// drift ribbon (inner)\nvar N = ARC_DRIFT.length ? 380 : 0, pts = [];")
p.rs("if (yr % 2 === 0 || yr === ARC_Y1)", "if ((yr - ARC_Y0) % Math.max(1, Math.round(ARC_SPAN / 9)) === 0 || yr === ARC_Y1)")
p.rs("g.fillText('INNER RIBBON = STORY → DATA, WIDER IS MORE DATA-DRIVEN', L + 10, Bb - 10);", "if (ARC_DRIFT.length) g.fillText('INNER RIBBON = STORY → DATA, WIDER IS MORE DATA-DRIVEN', L + 10, Bb - 10);")
p.rs("'Play the life arc from 2008'", "'Play the life arc from ' + ARC_Y0")
p.rs("ARC_THR.forEach(function (p) { if (ARC_REC[p[1]].y - ARC_REC[p[0]].y >= 10) held[p[0]] = 1; });", "ARC_THR.forEach(function (p) { if (ARC_REC[p[1]].y - ARC_REC[p[0]].y >= 3) held[p[0]] = 1; });")
p.rs(" year: st.year,\n", " year: st.year, y0: ARC_Y0, y1: ARC_Y1, hasDrift: ARC_DRIFT.length > 0,\n subj: (" + LV + ".name || 'DANA WHITFIELD').toUpperCase(), role: " + LV + ".name ? ((" + LV + ".lock && " + LV + ".lock.subjectLine) || '').split(' · ').slice(1).join(' · ') : 'VP OPERATIONS · NORTHLINE',\n")
p.rs("if (v.auto && !v.drag) v.tyaw += dt * 0.12;", "if (v.auto && !v.drag) v.tyaw += dt * 0.12;\nif (!ARC_REC.length) return;")
p.notice("arc", "NOT ENOUGH DATED RECORDS YET", "The life arc needs at least three records with a date. None of the saved sources state dates for these records, and the arc never guesses one. Add dates in the Life Trail, or run Auto Research to find dated posts, talks and interviews.", go=("ADD DATES IN THE LIFE TRAIL", "trail"))
p.save("arc.html")

# ---------------- PRINT ----------------
p = P("Print.dc.html")
p.chrome("Mind fingerprint. Ridges are shaped by seven communication traits from cited language. Marked points on the ridges are the quotes behind each trait. Click a marked point or a trait to read the evidence.")
p.rm("MIND FINGERPRINT · HOW SHE TALKS, THINKS AND TRUSTS, IN ONE PRINT", "MIND FINGERPRINT · HOW THEY TALK, THINK AND TRUST, IN ONE PRINT")
p.pronouns()
p.rs("var PR_RIDGES = 44;", "var PR_RIDGES = 44;\nvar PR_LIVE = window.__MP_LIVE && window.__MP_LIVE.print;\nif (PR_LIVE) { PR_DIMS = PR_LIVE.dims; PR_TRUST = PR_LIVE.trust; }")
p.rs("var conf = 4, total = 5;", "var conf = PR_LIVE ? PR_LIVE.calib.conf : 4, total = PR_LIVE ? PR_LIVE.calib.total : 5;")
p.rs(" calib: Math.round(conf / total * 100) + '%',\n calibLine: conf + ' of ' + total + ' logged predictions came true.'", " calib: total ? Math.round(conf / total * 100) + '%' : '—',\n calibLine: total ? conf + ' of ' + total + ' logged predictions came true.' : 'No predictions logged yet. Score them in the Lab.'")
p.notice("print", "NOT ENOUGH CITED LANGUAGE YET", "The fingerprint needs cited records of how this person talks. Add sources in their own voice, such as posts, talks or interviews, then open Print again.", rebuild=True)
p.save("print.html")

# ---------------- LAB ----------------
p = P("Lab.dc.html")
p.chrome("Hypothesis lab. Each crystal is a cited hypothesis about how this person decides. Height is its live score. Beams rise from the sources that back it. Green held in a meeting, red did not, blue is open. Click a crystal to read it and log what happened.")
p.pronouns()
p.rs("function lbCol(o)", "var LB_LIVE = window.__MP_LIVE && window.__MP_LIVE.lab;\nif (LB_LIVE) { LB_SRC = LB_LIVE.src; LB_H = LB_LIVE.h; }\nfunction lbCol(o)")
p.rs("setOut(i, o) {", "setOut(i, o) { if (LB_H[i].key && window.__mpLog) window.__mpLog({ action: 'outcome', key: LB_H[i].key, result: o === 'yes' ? 'confirmed' : (o === 'no' ? 'refuted' : 'clear') });")
p.notice("lab", "NO CITED HYPOTHESES YET", "The lab tests cited hypotheses. Use Rebuild analysis on the Omni View bar to create them from the saved sources.", rebuild=True)
p.save("lab.html")

# ---------------- VOICE ----------------
p = P("Voice.dc.html")
p.chrome("Inner monologue. A head made of light with a brain inside hears your line. The brain regions behind the predicted reaction light up, green when the line fits their cited patterns and red when it does not. Their predicted thought rises out of the head.")
p.pronouns()
p.rm(">Our platform can cut cost per load on one lane in 30 days.</textarea>", "></textarea>")
p.rm('placeholder="Type what you plan to say..."', 'placeholder="Type what you plan to say, then run it through their brain"')
p.rm("Lines you test here go to Message Lab and Reply in My Voice. What they really say, logged in Meeting Prep, re-scores these regions.", "Every line you test is saved to this person's learning loop. Results logged in Meeting Prep or Message Lab teach these regions what lands.")
p.rs("function vcRead(text) {", """var VC_LIVE = window.__MP_LIVE && window.__MP_LIVE.voice;
if (VC_LIVE) {
 VC_L = VC_LIVE.lines.length ? VC_LIVE.lines : [{ k: 'YOUR LINE', o: [{ say: 'Type a line on the left and run it through their brain.', think: 'Waiting for your line.', d: 0, cite: 'No hypotheses yet', r: [] }, { say: 'Type a line on the left and run it through their brain.', think: 'Waiting for your line.', d: 0, cite: 'No hypotheses yet', r: [] }] }];
 VC_RULES = VC_LIVE.rules.map(function (r) { return [{ test: function (t) { var low = ' ' + t.toLowerCase().replace(/[^a-z0-9$% ]+/g, ' ') + ' '; var n = 0; r.terms.forEach(function (w) { if (low.indexOf(w) >= 0) n++; }); return n >= r.need; } }, r.region, r.sign, r.think, r.w, r.cite, r.keys || []]; });
}
function vcRead(text) {""")
p.rs("return { say: text, think: lead.join(' '), d: Math.max(-20, Math.min(20, d)), cite:", "return { keys: [].concat.apply([], hits.map(function (r) { return r[6] || []; })), say: text, think: lead.join(' '), d: Math.max(-20, Math.min(20, d)), cite:")
p.rs("if (!hits.length) return { say: text, think: 'Where is the number? What do you want from me?', d: -4, cite: 'No match to her cited patterns. She waits for a number.', r: [['lang', -1]] };",
     "if (!hits.length) return { say: text, think: VC_LIVE ? 'Nothing here sounds like what I care about.' : 'Where is the number? What do you want from me?', d: -4, cite: VC_LIVE ? 'No match to their cited patterns or logged results.' : 'No match to her cited patterns. She waits for a number.', r: [['lang', -1]] };")
p.rs("this.draft = 'Our platform can cut cost per load on one lane in 30 days.';", "this.draft = VC_LIVE ? '' : 'Our platform can cut cost per load on one lane in 30 days.';")
p.rs("this.state = { ch: [0, 0, 0, 0, 0, 0],", "this.state = { ch: VC_L.map(function () { return 0; }),")
p.rs("hear: function () { var t = (self.draft || '').trim(); if (t) self.setState({ custom: vcRead(t), playing: false }); },",
     "hear: function () { var t = (self.draft || '').trim(); if (!t) return; var res = vcRead(t); self.setState({ custom: res, playing: false }); if (window.__mpLog) window.__mpLog({ action: 'tried', tool: 'voice', text: t, score: res.d, keys: res.keys || [] }); },")
p.rs(" sharpCount: sharp + ' OF 6 SHARPENED',", " sharpCount: sharp + ' OF ' + VC_L.length + ' SHARPENED',")
p.rs(" allText: sharp === 6 ? 'BACK TO MY DRAFT' : 'SHARPEN ALL',\n allSharp: function () { var x = sharp === 6 ? 0 : 1; self.setState({ ch: [x, x, x, x, x, x], custom: null }); },",
     " allText: sharp === VC_L.length ? 'BACK TO MY DRAFT' : 'SHARPEN ALL',\n allSharp: function () { var x = sharp === VC_L.length ? 0 : 1; self.setState({ ch: VC_L.map(function () { return x; }), custom: null }); },")
p.rm("YOUR PITCH · 6 LINES", "YOUR TALK TRACK · CITED vs GENERIC")
p.rs("endLine: end >= 60 ? 'Inside the yes zone. She is likely to agree to the pilot.' : (end >= 35 ? 'Still listening, not yet convinced.' : 'She has checked out before your ask.')",
     "endLine: end >= 60 ? 'Inside the yes zone. The track fits their cited patterns.' : (end >= 35 ? 'Still listening, not yet convinced.' : 'Checked out before your ask.')")
p.rs("'VOICE // 0412 · REGIONS LIGHT FROM HER CITED HYPOTHESES · THOUGHTS ARE PREDICTIONS'", "'VOICE // ' + (VC_LIVE ? VC_LIVE.rules.length + ' PATTERNS · ' + VC_LIVE.learned + ' LOGGED RESULTS' : '0412') + ' · THOUGHTS ARE PREDICTIONS, NOT QUOTES'")
p.rs("'HER INTEREST · LINE BY LINE'", "'THEIR INTEREST · LINE BY LINE'")
p.notice("voice", "NOTHING TO TEST AGAINST YET", "Voice needs cited hypotheses or logged results. Use Rebuild analysis on the Omni View bar, or log what happened in Meeting Prep.", rebuild=True)
p.save("voice.html")

# ---------------- TIDE ----------------
p = P("Tide.dc.html")
p.chrome("Emotional tide. Five bands of waves, one per tone found in dated public quotes: pride, drive, warmth, caution and frustration. A wave rises in the years their words carry that tone. Drag to turn, hover for any year, click a pin to read the quote.")
p.pronouns()
p.rm('min="2008" max="2026"', 'min="{{ty0}}" max="{{ty1}}"')
p.rs("line: 'Wins she names out loud'", "line: 'Wins named out loud'")
p.rs("line: 'Credit she gives to people'", "line: 'Credit given to people'")
p.rs("line: 'What wastes her time'", "line: 'What wastes their time'")
p.rs("var TD_ROWS = 4;", "var TD_ROWS = 4;\nvar TD_LIVE = window.__MP_LIVE && window.__MP_LIVE.tide;")
p.rs("var TD_FC = { y: 2027.15, c: 0, i: 0.55 };", "var TD_FC = { y: 2027.15, c: 0, i: 0.55 };\nvar TY0 = 2008, TY1 = 2026;\nif (TD_LIVE) { TD_Q = TD_LIVE.q; TD_TH = TD_LIVE.th; TD_FC = null; TY0 = TD_LIVE.y0; TY1 = TD_LIVE.y1; }\nvar TSPAN = Math.max(4, TY1 - TY0);")
p.rs("if (c === TD_FC.c) {", "if (TD_FC && c === TD_FC.c) {")
p.rs("this.state = { sel: 3, year: 2026,", "this.state = { sel: Math.min(3, TD_Q.length - 1), year: TY1,")
p.rs("cur: 2026.99,", "cur: TY1 + 0.99,")
p.s = p.s.replace("v.cur += dt * 2.2; if (v.cur >= 2026.99) { v.cur = 2026.99; this.setState({ sweeping: false, year: 2026 }); }",
                  "v.cur += dt * 2.2 * TSPAN / 18; if (v.cur >= TY1 + 0.99) { v.cur = TY1 + 0.99; this.setState({ sweeping: false, year: TY1 }); }")
p.rs("return (t - 2017.5) * 0.45;", "return (t - (TY0 + TY1 + 1) / 2) * 8.1 / TSPAN;")
p.rs("for (var xm = 2008; xm <= 2027.4; xm += 0.25)", "for (var xm = TY0; xm <= TY1 + 1.4; xm += TSPAN / 72)")
p.rs("for (var yr = 2008; yr <= 2026; yr += 2)", "for (var yr = TY0; yr <= TY1; yr += Math.max(1, Math.round(TSPAN / 9)))")
p.rs("var t = 2007.6 + n / NS * 19.8;", "var t = TY0 - 0.4 + n / NS * (TSPAN + 1.8);")
p.rs("var base0 = P(TX(2007.6), 0, z), base1 = P(TX(2027.4), 0, z);", "var base0 = P(TX(TY0 - 0.4), 0, z), base1 = P(TX(TY1 + 1.4), 0, z);")
p.rs("fc = tt > 2026.99, lit = tt <= v.cur || (fc && v.cur >= 2026.9);", "fc = !!TD_FC && tt > TY1 + 0.99, lit = tt <= v.cur || (fc && v.cur >= TY1 + 0.9);")
p.rs("if (v.cur >= 2026.9) { var fz", "if (TD_FC && v.cur >= TY1 + 0.9) { var fz")
p.rs("var lab = P(TX(2008.3),", "var lab = P(TX(TY0 + 0.3),")
p.rs("(v.hy > 2026.99 ? ' · FORECAST' : '')", "(TD_FC && v.hy > TY1 + 0.99 ? ' · FORECAST' : '')")
p.rs("self.v.cur = 2008; self.setState({ sweeping: true, year: 2008 });", "self.v.cur = TY0; self.setState({ sweeping: true, year: TY0 });")
p.rs("pick: function () { self.setState({ theme: on ? -1 : i, year: 2026, sweeping: false }); }", "pick: function () { self.setState({ theme: on ? -1 : i, year: TY1, sweeping: false }); }")
p.rs(" year: st.year, mood: mood,", " year: st.year, ty0: TY0, ty1: TY1, mood: mood,")
p.rs("var moods = { pride: 'Pride leads: she is posting wins with numbers.', drive: 'Drive leads: she is pushing for the next number.', warm: 'Warmth leads: she is crediting her people.', caution: 'Caution leads: she is warning against big change.', frus: 'Frustration leads: she is calling out wasted time.' };",
     "var moods = { pride: 'Pride leads: wins named out loud.', drive: 'Drive leads: pushing for the next result.', warm: 'Warmth leads: credit given to people.', caution: 'Caution leads: warnings about change.', frus: 'Frustration leads: calling out wasted time.' };")
p.rs("var mood = bv > 0.25 ? moods[TD_CH[best].id] : 'Quiet year in her public record. Few quotes to read.';", "var mood = bv > 0.25 ? moods[TD_CH[best].id] : 'Quiet year in the public record. Few dated quotes to read.';")
p.rs("g.fillText('TIDE // 0412 · ' + TD_Q.length + ' CITED CRESTS", "g.fillText('TIDE // ' + TY0 + '–' + TY1 + ' · ' + TD_Q.length + ' CITED CRESTS")
p.rs("DASHED = FORECAST'", "' + (TD_FC ? 'DASHED = FORECAST' : 'TONE FROM WORDS IN EACH QUOTE')")
p.rm("New posts and talks found by Auto Research add crests here. Campaign Studio and Meeting Prep use the forecast window to time outreach.", "New dated posts and talks found by Auto Research add crests here. Use the waves to choose the tone of your next message.")
p.notice("tide", "NOT ENOUGH DATED QUOTES YET", "The tide needs at least three quotes with a clear tone from pages that state when they were published. Run Auto Research for dated posts, talks and interviews, then rebuild.", rebuild=True, go=("RUN AUTO RESEARCH", "research"))
p.save("tide.html")

# ---------------- MIRROR ----------------
p = P("Mirror.dc.html")
p.chrome("Mirror mode. Your message's communication fingerprint on the left, this person's on the right, built from their cited language. Green threads join traits where you match, red arcs mark traits where you clash. Paste a draft to read your print.")
p.pronouns()
p.rm(">Hi Dana, hope you are well! I wanted to reach out because our platform helps logistics leaders transform operations end to end. Our customers love the visibility. Would you be open to exploring some options together? Happy to share a deck.</textarea>",
     ' placeholder="Paste the message you plan to send"></textarea>')
p.rm("Your print comes from what you send in Message Lab and Reply in My Voice. The fixed draft goes back to Message Lab and into Voice to test line by line.",
     "Each draft you reshape is saved to this person's learning loop. Test single lines in Voice, and log how the sent message went in Message Lab.")
p.rs("function mrClamp(x)", """var MR_LIVE = window.__MP_LIVE && window.__MP_LIVE.mirror;
function mrClamp(x)""")
p.rs("class Component extends DCLogic {", """if (MR_LIVE) { MR_DIMS = MR_LIVE.dims.map(function (d) { return { l: d.l, r: d.r, you: 50, her: d.v, known: d.known, title: d.title, yt: d.yt, ht: d.ht, hears: d.hears, fix: d.fix, cite: d.cite }; }); MR_DRAFT = ''; MR_REWRITE = null; }
class Component extends DCLogic {""")
p.rs("this.state = { dim: 3, coach: false, base: mrRead(MR_DRAFT), custom: false };", "this.state = { dim: 3, coach: false, base: MR_LIVE ? MR_DIMS.map(function () { return 50; }) : mrRead(MR_DRAFT), custom: !!MR_LIVE };")
p.rs("gap = Math.abs(yv[d] - hv[d]), sel", "gap = MR_DIMS[d].known === false ? 0 : Math.abs(yv[d] - hv[d]), sel")
p.rs("var gaps = MR_DIMS.map(function (d, i) { return Math.abs(yv[i] - d.her); });", "var gaps = MR_DIMS.map(function (d, i) { return d.known === false ? 0 : Math.abs(yv[i] - d.her); });\nvar nKnown = Math.max(1, MR_DIMS.filter(function (d) { return d.known !== false; }).length);")
p.rs("var match = Math.max(0, Math.round(100 - gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length * 1.4));", "var match = Math.max(0, Math.round(100 - gaps.reduce(function (a, b) { return a + b; }, 0) / nKnown * 1.4));")
p.rs(" coach: function () { self.setState({ coach: !st.coach }); },", " coach: function () { if (!st.coach && MR_LIVE && window.__mpLog && (self.draft || '').trim()) window.__mpLog({ action: 'tried', tool: 'mirror', text: self.draft.trim() }); self.setState({ coach: !st.coach }); },")
p.rs(" rewrite: st.custom ? ", " rewrite: st.custom || !MR_REWRITE ? ")
p.rs("[RX, 'rgba(255,179,0,', hv, 'DANA', -1]", "[RX, 'rgba(255,179,0,', hv, (window.__MP_LIVE && window.__MP_LIVE.name ? String(window.__MP_LIVE.name).split(' ')[0] : 'DANA').toUpperCase(), -1]")
p.rs("hears: gp < 18 ? 'She hears someone who talks like her.' : D.hears", "hears: gp < 18 ? 'This reads like someone who talks the way they do.' : D.hears")
p.rs("(gp < 18 ? 'Close to how she talks.' : D.yt)", "(gp < 18 ? 'Close to how they talk.' : D.yt)")
p.rs("'RESHAPE IT TO HER PRINT'", "'RESHAPE IT TO THEIR PRINT'")
p.notice("mirror", "NOT ENOUGH CITED LANGUAGE YET", "Mirror compares your draft to how this person talks. Add sources in their own voice, such as posts, talks or interviews, then open Mirror again.", rebuild=True)
p.save("mirror.html")

# One View dashboard commands (support.js routes mp-gev-cmd messages to onCommand)
CMDS = {'arc': "onCommand(c) { var self = this; if (c.kind === 'arc-year' && isFinite(c.year)) { var y = Math.max(ARC_Y0, Math.min(ARC_Y1, Math.round(c.year))); this.v.auto = false; this.setState({ year: y, playing: false }); var er = ARC_ERAS[arcEra(y)]; if (window.__mpEvent) window.__mpEvent({ tool: 'arc', text: y + (er ? ' · ' + er.name : '') }); } else if (c.kind === 'arc-play') { this.v.cur = ARC_Y0; this.setState({ playing: true, year: ARC_Y0 }); } }\n", 'print': "onCommand(c) { if (c.kind === 'print-dim' && PR_DIMS[c.i]) { this.setState({ dim: c.i, mn: -1 }); var d = PR_DIMS[c.i]; if (window.__mpEvent) window.__mpEvent({ tool: 'print', text: d.l + ' / ' + d.r + ' · ' + d.title }); } }\n", 'lab': "onCommand(c) { if (c.kind === 'lab-select') { var i = -1; LB_H.forEach(function (h, k) { if (h.key === c.key) i = k; }); if (i < 0) return; this.setState({ sel: i }); var h = LB_H[i]; if (window.__mpEvent) window.__mpEvent({ tool: 'lab', text: h.code + ' · ' + h.p + '% · ' + h.short }); } }\n", 'voice': "onCommand(c) { if (c.kind === 'voice-test' && c.text) { var t = String(c.text).slice(0, 600); var res = vcRead(t); this.draft = t; this.setState({ custom: res, playing: false }); if (window.__mpLog) window.__mpLog({ action: 'tried', tool: 'voice', text: t, score: res.d, keys: res.keys || [] }); if (window.__mpEvent) window.__mpEvent({ tool: 'voice', tone: res.d > 0 ? 'good' : (res.d < 0 ? 'bad' : ''), text: (res.d > 0 ? '+' : '') + res.d + ' interest · ' + res.think }); } }\n", 'tide': "onCommand(c) { var ev = null; if (c.kind === 'tide-year' && isFinite(c.year)) { var y = Math.max(TY0, Math.min(TY1, Math.round(c.year))); this.setState({ year: y, sweeping: false }); ev = 'Year ' + y; }\n else if (c.kind === 'tide-theme' && TD_TH[c.i]) { this.setState({ theme: c.i, year: TY1, sweeping: false }); ev = TD_TH[c.i].p + ' · ' + TD_TH[c.i].verdict; }\n else if (c.kind === 'tide-map') { this.setState({ view: 'map' }); ev = 'Mood map'; }\n if (ev && window.__mpEvent) window.__mpEvent({ tool: 'tide', text: ev, tone: /LAND/.test(ev) ? 'good' : (/FAIL/.test(ev) ? 'bad' : '') }); }\n", 'mirror': "onCommand(c) { var self = this; if (c.kind === 'mirror-read' && c.text) { var t = String(c.text).slice(0, 4000); this.draft = t; this.setState({ base: mrRead(t), coach: false, custom: true }); if (MR_LIVE && window.__mpLog) window.__mpLog({ action: 'tried', tool: 'mirror', text: t }); setTimeout(function () { var r = self.renderVals(); var top = r.top && r.top[0]; if (window.__mpEvent) window.__mpEvent({ tool: 'mirror', tone: r.match >= 75 ? 'good' : (r.match < 55 ? 'bad' : ''), text: 'Match ' + r.match + ' · ' + r.clashes + (top ? ' · fix first: ' + top.title : '') }); }, 0); } }\n"}
for name, body in CMDS.items():
    path = "public/gev/" + name + ".html"
    t = open(path).read()
    assert t.count("frame(now) {") == 1, name
    t = t.replace("frame(now) {", body + "frame(now) {")
    open(path, "w").write(t)
    print(name, "commands ok")
