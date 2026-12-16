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
s=s.replace('dana-whitfield-ops','').replace('03 COCKPIT','03 REHEARSE')
s=s.replace('FICTIONAL SUBJECT · SAMPLE DATA','PUBLIC PROFESSIONAL SIGNALS ONLY')
t=s[:s.index('<script type="text/x-dc"')]
bad=re.findall(r".{40}(?:Dana|Whitfield|Northline|DANA|FICTIONAL).{40}",t)
open("public/gev/lock.html","w").write(s); print("lock ok", bad[:5])
