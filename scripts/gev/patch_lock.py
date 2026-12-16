import re
s=open("docs/design/gods-eye/Boot.dc.html").read()
def rep(a,b,n=1):
    global s
    c=s.count(a); assert c==n,(a,c); s=s.replace(a,b)
LV='window.__MP_LIVE'; LK=LV+'.lock'
rep('this.NODES = [','this.NODES = '+LV+'.nodes || [')
rep("txt('DANA WHITFIELD · VP OPERATIONS · NORTHLINE FREIGHT'","txt(("+LK+" && "+LK+".subjectLine) || 'SUBJECT'")
rep("var idv = (0.12 + 0.842 * ease((p - 0.1) / 0.6)).toFixed(3);","var idv = "+LK+" ? (Number("+LK+".lock) * ease((p - 0.1) / 0.6)).toFixed(3) : (0.12 + 0.842 * ease((p - 0.1) / 0.6)).toFixed(3);")
rep("['FRAGMENTS FOUND', String(Math.round(found * 1.6))","['SAVED CAPTURES', String("+LK+" ? Math.round("+LK+".found * Math.min(1, p / 0.4)) : Math.round(found * 1.6))")
rep("['NAMESAKES CUT', String(cut)], ['BROKER PAGES BLOCKED', String(blocked)]","['NAMESAKES CUT', String("+LK+" ? ("+"p > 0.45 ? "+LK+".cut : 0) : cut)], ['BROKER PAGES BLOCKED', String("+LK+" ? (p > 0.45 ? "+LK+".blocked : 0) : blocked)]")
rep("var res = [['Name variants'","var res = ("+LK+" && "+LK+".res) || [['Name variants'")
for a_,b_ in [("Boot.dc.html","lock.html?live=1"),("Main.dc.html","brain.html?live=1"),("Cockpit.dc.html","rehearse.html?live=1")]: s=s.replace('href="'+a_+'"','href="'+b_+'"')
i=s.index('<aside style="position:absolute;right:20px;top:84px;width:262px'); j=s.index('</aside>',i)+len('</aside>')
s=s[:i]+'''<aside aria-label="Identity evidence" style="position:absolute;right:20px;top:84px;bottom:92px;width:310px;display:flex;flex-direction:column;padding:12px;background:rgba(2,4,7,.88);border:1px solid rgba(0,255,255,.18);z-index:3">
<div style="font-size:10px;letter-spacing:.2em;color:#7fc9db;border-bottom:1px solid rgba(0,255,255,.25);padding-bottom:6px">IDENTITY EVIDENCE · {{live.lock.kept}} LOCKED · {{live.lock.cut}} CUT · {{live.lock.blocked}} BLOCKED</div>
<div style="flex:1;min-height:0;overflow:auto;margin-top:8px;display:flex;flex-direction:column;gap:6px">
<sc-for list="{{live.lock.sources}}" as="s"><a href="{{s.url}}" target="_blank" rel="noopener noreferrer" style="display:block;padding:7px 9px;border:1px solid rgba(0,255,255,.12);border-left:3px solid {{s.color}};color:#d9f1f5;text-decoration:none;font-family:Inter,sans-serif;font-size:12px;line-height:1.35"><span style="font-family:ui-monospace,monospace;font-size:9px;letter-spacing:.14em;color:{{s.color}}">{{s.status}}</span> {{s.name}}<br><span style="font-size:11px;color:#8fb3c0">{{s.host}} · {{s.why}}</span></a></sc-for>
</div>
<div style="margin-top:8px;font-size:9px;letter-spacing:.14em;line-height:1.7;color:#7f9fab">PUBLIC PROFESSIONAL SOURCES ONLY · NO CONTACT, ADDRESS OR BREACH DATA</div>
</aside>'''+s[j:]
s=s.replace('dana-whitfield-ops','').replace('03 COCKPIT','03 REHEARSE')
s=s.replace('FICTIONAL SUBJECT · SAMPLE DATA','PUBLIC PROFESSIONAL SIGNALS ONLY')
t=s[:s.index('<script type="text/x-dc"')]
bad=re.findall(r".{40}(?:Dana|Whitfield|Northline|DANA|FICTIONAL).{40}",t)
open("public/gev/lock.html","w").write(s); print("lock ok", bad[:5])
