import re
s=open("docs/design/gods-eye/Cockpit.dc.html").read()
def rep(a,b,n=1):
    global s
    c=s.count(a); assert c==n,(a,c); s=s.replace(a,b)
LV='window.__MP_LIVE'; RH=LV+'.rehearsal'
rep('var CK_SEG = [','var CK_SEG = ('+RH+' && '+RH+'.seg) || ('+LV+'.nodes ? [{"k": "OPEN", "opts": [{"id": "x0", "short": "Not enough evidence", "full": "Fewer than two cited hypotheses. Run Rebuild analysis first.", "d": [0, 0], "r": "a", "says": "No cited hypotheses to rehearse against yet.", "cite": "None"}]}] : null) || [')
rep('var CK_DRAFT = {','var CK_DRAFT = ('+RH+' && '+RH+'.draft) || ('+LV+'.nodes ? {"OPEN": "x0"} : null) || {')
rep("txt('DANA WHITFIELD · VP OPERATIONS'","txt(("+RH+" && "+RH+".subjectLine) || 'SUBJECT'")
rep("'Meeting brief · Dana Whitfield, VP Operations\\n'","'Meeting brief · ' + (("+RH+" && "+RH+".briefName) || 'Subject') + '\\n'")
pairs=[("3D rehearsal of your meeting with Dana Whitfield.","3D rehearsal of your meeting with {{live.name}}."),
("Altitude is her conviction, gate color is her predicted","Altitude is their conviction, gate color is their predicted"),
("TEST YOUR TALK TRACK AGAINST HER BRAIN","TEST YOUR TALK TRACK AGAINST THEIR BRAIN"),
("The brain predicts how she reacts, using her cited hypotheses.","The brain predicts how they react, using their cited hypotheses. Directional, not a forecast."),
("SHE HAS STOPPED LISTENING BEFORE THIS","THEY HAVE STOPPED LISTENING BEFORE THIS"),
("CHANCE SHE SAYS YES","CHANCE OF A YES"),("None. Every segment lands with her.","None. Every segment lands."),
("QUESTIONS SHE WILL ASK","QUESTIONS THEY WILL ASK"),("'She will likely say: '","'Likely reply: '"),
("'PREDICTED: SHE SAYS YES'","'PREDICTED: THEY SAY YES'"),("'PREDICTED: SHE SAYS NO'","'PREDICTED: THEY SAY NO'"),
("'Lost her at '","'Lost them at '"),("'She stops listening at '","'They stop listening at '")]
for a,b in pairs:
    assert a in s,(a); s=s.replace(a,b)
rep("'FLIGHT PLAN · PREDICTED FROM 11 HYPOTHESES'","'FLIGHT PLAN · PREDICTED FROM ' + ("+RH+" ? "+RH+".hypotheses : 11) + ' CITED HYPOTHESES'")
for a_,b_ in [("Boot.dc.html","lock.html?live=1"),("Main.dc.html","brain.html?live=1"),("Cockpit.dc.html","rehearse.html?live=1")]: s=s.replace('href="'+a_+'"','href="'+b_+'"')
s=s.replace('dana-whitfield-ops','').replace('FICTIONAL SUBJECT · SAMPLE DATA','PUBLIC PROFESSIONAL SIGNALS ONLY')
t=s[:s.index('<script type="text/x-dc"')]
s=s.replace('03 COCKPIT','03 REHEARSE')
print("rehearse ok", re.findall(r".{30}(?:Dana|Whitfield|Northline|FICTIONAL|\bher\b|\bshe\b|\bShe\b).{30}",t)[:6])
open("public/gev/rehearse.html","w").write(s)
