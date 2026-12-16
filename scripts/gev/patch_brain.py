import re
src=open("docs/design/gods-eye/Main.dc.html").read()
s=src
def rep(a,b,n=1):
    global s
    c=s.count(a); assert c==n,(a,c); s=s.replace(a,b)
LV='window.__MP_LIVE'
rep('this.NODES = [', 'this.NODES = '+LV+'.nodes || [')
rep('var N = this.NODES || [', 'var N = this.NODES || '+LV+'.nodes || [')
rep('this.LINKS = [["core", "think"', 'this.LINKS = '+LV+'.links || [["core", "think"')
rep('var L = [["core", "think"', 'var L = '+LV+'.links || [["core", "think"')
rep("sel: 'dec', year: 2026,", "sel: "+LV+".nodes ? 'core' : 'dec', year: new Date().getFullYear(),")
rep("txt('DANA WHITFIELD', W - 20", "txt("+LV+".subject || 'SUBJECT', W - 20")
rep("txt('VP OPERATIONS · NORTHLINE FREIGHT'", "txt("+LV+".headline || ''")
rep("nd2.cites * 23", "nd2.cites")
rep("(seln.conf == null ? '31 SRC'", "(seln.conf == null ? ("+LV+".nodes ? seln.cites + ' CITES' : '31 SRC')")
rep("confShown: lv == null ? '31 SRC'", "confShown: lv == null ? ("+LV+".nodes ? "+LV+".sources + ' SRC' : '31 SRC')")
rep("seq = ['risk', 'dec', 'proof', 'core']", "seq = "+LV+".path || ['risk', 'dec', 'proof', 'core']")
rep("steps: [['1', 'Risk', 'wary of network-wide change'], ['2', 'Decisions', 'pilot before rollout'], ['3', 'Proof', 'cost per load and a site lead quote'], ['4', 'Core', 'measure, pilot, then scale']].map(",
    "steps: ("+LV+".steps || []).map(function (x, i) { return [String(i + 1), x.k, x.d]; }).map(")
s=s.replace('3D brain map of Dana Whitfield.','3D brain map of {{live.name}}.')
rep('"Would she approve a 90-day rollout?"','{{live.question}}')
i=s.index('Not as pitched. Offer 30 days in one lane.'); j=s.index('</div>',i)
s=s[:i]+'{{live.answer}}'+s[j:]
rep('<span>FICTIONAL SUBJECT · SAMPLE DATA · REGIONS ARE A MAP, NOT NEUROSCIENCE</span>','<span>{{live.footer}}</span>')
i=s.index('SENSORY INPUT · 23 LANES</div>'); j=s.index('</aside>',i)
s=s[:i]+'''SENSORY INPUT · {{live.sources}} SAVED SOURCES</div>
<div style="color:#9cc4d4;line-height:1.5">Only identity-bound captures feed this brain. Broker and contact-data pages are blocked.</div>
</div>
<div style="border:1px solid rgba(0,255,255,.15);padding:10px">
<div style="font-size:10px;letter-spacing:.2em;color:#36dcff">CALIBRATION</div>
<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:6px"><span style="font-size:24px;color:#e8fbff">{{live.outcomes}}</span><span style="color:#9cc4d4">LOGGED OUTCOMES</span></div>
<div style="color:#7f9fab;margin-top:6px">Log Yes or No under a synapse after a meeting to calibrate it.</div>
</div>
'''+s[j:]
s=s.replace('min="2014" max="2026"','min="2014" max="{{live.maxYear}}"')
for a_,b_ in [("Boot.dc.html","lock.html?live=1"),("Main.dc.html","brain.html?live=1"),("Cockpit.dc.html","rehearse.html?live=1")]: s=s.replace('href="'+a_+'"','href="'+b_+'"')
s=s.replace('dana-whitfield-ops','').replace('03 COCKPIT','03 REHEARSE')
assert not re.search(r"Dana|Whitfield|Northline|NORTHLINE|DANA", s[:s.index('<script type="text/x-dc"')]), "template still has sample names"
open("public/gev/brain.html","w").write(s)
print("ok")
