from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path("artifacts/report-ui")
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    # Device-only speech transport mock; there is no external speech service.
    page.add_init_script("""(() => {
      const synth={speaking:false,pending:false,last:null,addEventListener(){},removeEventListener(){},
        getVoices(){return [{voiceURI:'local',name:'Local test',lang:'en-US',localService:true,default:true},{voiceURI:'remote',name:'Remote test',lang:'en-US',localService:false}]},
        speak(u){this.speaking=true;this.last=u;window.testSpoken=u.text;u.onstart?.();u.onboundary?.();},
        cancel(){this.speaking=false;this.last=null;}
      };
      Object.defineProperty(window,'speechSynthesis',{value:synth});
      window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
    })()""")
    page.goto("http://127.0.0.1:4174/code-face.html",wait_until="networkidle")
    face=page.get_by_role("region",name="Mindprint code face")
    expect(face).to_be_visible()
    expect(face).to_contain_text("AI simulation")
    canvas=face.get_by_test_id("code-face-canvas")
    expect(canvas).to_be_visible()
    page.wait_for_timeout(180)
    assert canvas.evaluate("c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return a.some((v,i)=>i%4===0&&v>160)}")
    expect(face.get_by_label("Synthetic device voice").locator("option")).to_have_count(1)
    expect(face.get_by_role("button",name="Speak reply")).to_be_disabled()
    page.get_by_role("button",name="Start question").click()
    expect(face).to_contain_text("PROCESSING")
    page.get_by_role("button",name="Complete reply").click()
    expect(face).to_contain_text("READY")
    face.get_by_role("button",name="Speak reply").click()
    expect(face).to_contain_text("SPEAKING")
    assert "consider the evidence" in page.evaluate("window.testSpoken")
    face.get_by_role("button",name="Stop voice").click()
    face.get_by_role("button",name="Enlarge").click()
    expect(face.get_by_role("button",name="Compact")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    page.screenshot(path=str(out/"code-face-mobile.png"))
    face.get_by_role("button",name="Hide face").click()
    expect(canvas).to_have_count(0)
    face.get_by_role("button",name="Show face").click()
    expect(canvas).to_be_visible()
    assert not errors,errors
    browser.close()
print("PASS: binary face canvas, live conversation states, local-only audio, mobile expand and hide.")
