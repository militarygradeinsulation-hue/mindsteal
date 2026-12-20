from pathlib import Path
from playwright.sync_api import sync_playwright, expect

out = Path("artifacts/report-ui")
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
    for width, height in [(1440, 900), (390, 844)]:
        page = browser.new_page(viewport={"width": width, "height": height})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto("http://127.0.0.1:4174/brain-code-report.html", wait_until="networkidle")
        report = page.get_by_role("article", name="Brain Code intelligence report")
        expect(report.get_by_role("heading", name="Taylor Example", exact=True)).to_be_visible()
        expect(report.locator("details")).to_have_count(0)
        expect(report.locator("select")).to_have_count(0)
        brain = report.get_by_role("region", name="Interactive intelligence brain")
        expect(brain.get_by_role("button", name="Anatomical brain", exact=True)).to_have_attribute("aria-pressed", "true")
        anatomical = brain.get_by_label("Anatomical wireframe brain", exact=True)
        expect(anatomical.locator("canvas")).to_be_visible(timeout=60000)
        expect(anatomical.locator('[data-brain-engine="anatomical-webgl"]')).to_be_visible()
        inspector = brain.get_by_role("complementary", name="Selected brain evidence")
        expect(inspector).to_contain_text("Supporting sources")
        directory = brain.get_by_role("region", name="Anatomical brain record directory")
        expect(directory).to_be_visible()
        expect(directory.get_by_role("button", pressed=True).first).to_be_visible()
        brain.get_by_role("button", name="Evidence density on", exact=True).click()
        expect(brain.get_by_role("button", name="Evidence density off", exact=True)).to_be_visible()
        brain.get_by_role("button", name="Evidence density off", exact=True).click()
        brain.get_by_role("button", name="Zoom anatomical brain in", exact=True).click()
        page.screenshot(path=str(out / f"website-anatomical-{width}.png"))
        title = inspector.locator("h4").inner_text()
        brain.get_by_role("button", name="Evidence map", exact=True).click()
        # The evidence renderer is loaded asynchronously after switching modes.
        # Wait for its canvas rather than assuming it mounts within 5 seconds.
        expect(brain.get_by_label("Interactive evidence brain", exact=True)).to_be_visible(timeout=60000)
        expect(brain.locator("canvas")).to_be_visible(timeout=60000)
        expect(inspector.locator("h4")).to_have_text(title)
        expect(inspector).to_be_visible()
        expect(inspector).to_contain_text("Supporting sources")
        expect(inspector).to_contain_text("Connected records")
        expect(brain.get_by_role("region", name="Brain record directory")).to_be_visible()
        inspector.get_by_role("button").first.click()
        expect(inspector).to_contain_text("Supporting sources")
        brain.get_by_role("button", name="Zoom brain in", exact=True).click()
        expect(brain.get_by_label("Brain zoom")).not_to_have_text("100%")
        brain.get_by_role("button", name="Reset brain camera").click()
        expect(brain.get_by_label("Brain zoom")).to_have_text("100%")
        expect(report.get_by_role("heading", name="Professional background and chronological records")).to_be_visible()
        expect(report.get_by_role("heading", name="Evidence library")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 2"), "Report has horizontal overflow"
        assert not errors, errors
        page.screenshot(path=str(out / f"website-brain-{width}.png"), full_page=True)
        page.close()
    for width,height in [(1440,900),(390,844)]:
        page=browser.new_page(viewport={"width":width,"height":height})
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.goto("http://127.0.0.1:4174/brain-code-report.html?full-report=1",wait_until="networkidle")
        scene=page.get_by_label("3D thinking connection paths for Taylor Example",exact=True)
        expect(page.get_by_label("Brain renderer",exact=True)).to_have_value("webgl")
        expect(page.get_by_label("3D brain appearance",exact=True)).to_have_value("bw-stencil")
        expect(scene.locator("canvas")).to_be_visible(timeout=60000)
        expect(scene.locator('[data-brain-engine="anatomical-webgl"]')).to_be_visible()
        scene.get_by_role("button",name="Zoom anatomical brain in",exact=True).click()
        expect(scene.get_by_role("button",name="Toggle evidence density",exact=True)).to_be_visible()
        scene.get_by_role("button",name="Toggle evidence density",exact=True).click()
        expect(scene.get_by_role("button",name="Toggle evidence density",exact=True)).to_have_attribute("aria-pressed","true")
        inspector=page.get_by_label("Selected connection path evidence",exact=True)
        title=inspector.locator("h3").inner_text()
        page.screenshot(path=str(out/f"full-report-original-brain-{width}.png"))
        page.get_by_label("Brain renderer",exact=True).select_option("evidence")
        expect(scene.get_by_label("Interactive evidence brain",exact=True)).to_be_visible()
        expect(inspector.locator("h3")).to_have_text(title)
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 2")
        assert not errors,errors
        page.close()
    # On a mobile viewport with WebGL disabled, render the same anatomy.
    for url in ["http://127.0.0.1:4174/brain-code-report.html?full-report=1","http://127.0.0.1:4174/brain-code-report.html"]:
        page=browser.new_page(viewport={"width":390,"height":844},has_touch=True,is_mobile=True)
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.add_init_script("""const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='webgl2'||type==='webgl'||type==='experimental-webgl')return null;return original.call(this,type,...args);}""")
        page.goto(url,wait_until="networkidle")
        brain=page.locator('[data-brain-engine="anatomical-software"]')
        expect(brain).to_be_visible(timeout=60000)
        expect(brain.locator("canvas")).to_be_visible()
        page.wait_for_function("""()=>{const c=document.querySelector('[data-brain-engine="anatomical-software"] canvas');if(!c||!c.width)return false;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let bright=0;for(let i=0;i<d.length;i+=16){if(d[i]>70&&d[i+1]>70&&d[i+2]>70)bright++;}return bright>100;}""")
        expect(page.get_by_label("Interactive evidence brain",exact=True)).to_have_count(0)
        if "full-report" in url:
            expect(page.get_by_label("Brain renderer",exact=True)).to_have_value("webgl")
        else:
            expect(page.get_by_role("button",name="Anatomical brain",exact=True)).to_have_attribute("aria-pressed","true")
        brain.get_by_role("button",name="Zoom anatomical brain in",exact=True).click()
        expect(brain.get_by_label("Anatomical brain zoom",exact=True)).to_have_text("118%")
        brain.get_by_role("button",name="Fit graph",exact=True).click()
        expect(brain.get_by_label("Anatomical brain zoom",exact=True)).to_have_text("100%")
        heat=brain.get_by_role("button",name="Toggle evidence density",exact=True)
        before=heat.get_attribute("aria-pressed")
        heat.click()
        expect(heat).to_have_attribute("aria-pressed","false" if before=="true" else "true")
        brain.locator("canvas").scroll_into_view_if_needed()
        page.screenshot(path=str(out / ("full-report-software-390.png" if "full-report" in url else "website-anatomical-software-390.png")))
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 2")
        assert not errors,errors
        page.close()
    for width,height in [(1440,900),(390,844)]:
        page=browser.new_page(viewport={"width":width,"height":height},has_touch=width<500)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto("http://127.0.0.1:4174/brain-code-report.html?room",wait_until="networkidle")
        page.get_by_role("button",name="Mind Space",exact=True).click()
        room=page.get_by_role("dialog",name="Taylor Example")
        scene=room.locator("canvas")
        expect(scene).to_be_visible()
        page.wait_for_function("""()=>{const c=document.querySelector('.mind-world canvas');if(!c||c.width<=300||!c.onpointerdown)return false;if(c.dataset.engine==='webgl')return c.dataset.ready==='1';const g=c.getContext('2d');return !!g&&g.getImageData(1,1,1,1).data[3]>0}""")
        page.screenshot(path=str(out/f"mind-space-{width}.png"))
        room.get_by_role("button",name="Pause motion").click()
        if width==390 and scene.get_attribute("data-engine")=="webgl":
            pad=room.locator(".mind-stick")
            expect(pad).to_be_visible()
            before_touch=scene.evaluate("c=>c.toDataURL()")
            finger=page.context.new_cdp_session(page)
            def touch(kind,*points):
                finger.send("Input.dispatchTouchEvent",{"type":kind,"touchPoints":[{"x":x,"y":y,"id":i} for i,(x,y) in enumerate(points)]})
            b=scene.bounding_box()
            x,y=b["x"]+b["width"]*.55,b["y"]+b["height"]*.44
            touch("touchStart",(x,y))
            touch("touchMove",(x+55,y+15))
            touch("touchEnd")
            page.wait_for_timeout(550)
            assert scene.evaluate("c=>c.toDataURL()")!=before_touch
            before_pinch=scene.evaluate("c=>c.toDataURL()")
            touch("touchStart",(x-25,y),(x+25,y))
            touch("touchMove",(x-80,y),(x+80,y))
            touch("touchEnd")
            page.wait_for_timeout(550)
            assert scene.evaluate("c=>c.toDataURL()")!=before_pinch
            finger.detach()
        scene.focus()
        before=scene.evaluate("c=>c.toDataURL()")
        page.keyboard.down("a")
        page.wait_for_timeout(420)
        page.keyboard.up("a")
        assert scene.evaluate("c=>c.toDataURL()")!=before
        room.locator("nav button").filter(has_text="Origins").click()
        expect(room.locator("aside")).to_contain_text("Operations Director")
        room.get_by_label("Search gallery").fill("Operations Director")
        expect(room.locator("article h3")).to_contain_text("Operations Director")
        page.wait_for_timeout(1400)
        page.screenshot(path=str(out/f"mind-origins-{width}.png"))
        room.locator("nav button").filter(has_text="Possibilities").click()
        room.get_by_role("button",name="Test it first",exact=True).click()
        expect(room.locator("article")).to_contain_text("small experiment")
        room.get_by_role("button",name="Inner World").click()
        expect(scene).to_have_attribute("data-surface","cortex",timeout=25000)
        expect(room.locator("article")).to_contain_text("regional expansion")
        expect(room.locator("article")).not_to_contain_text("invented an unsupported")
        page.wait_for_timeout(1300)
        page.screenshot(path=str(out/f"mind-living-{width}.png"))
        room.get_by_role("button",name="Feeling",exact=True).click()
        expect(room.locator("blockquote")).to_contain_text("felt proud")
        room.get_by_role("button",name="Pin this passage to compare").click()
        room.get_by_role("button",name="Doubt",exact=True).click()
        expect(room.locator(".mind-pair")).to_contain_text("felt proud")
        expect(room.locator("blockquote")).to_contain_text("I worry")
        room.get_by_role("button",name="Release passage").click()
        first=room.locator("blockquote").inner_text()
        room.locator("article section").filter(has_text="Possible connections").locator("button").first.click()
        expect(room.locator("blockquote")).not_to_have_text(first)
        room.get_by_role("button",name="Network",exact=True).click()
        expect(scene).to_have_attribute("data-surface","network")
        assert room.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        room.get_by_role("button",name="Leave Mind Space").click()
        expect(room).to_have_count(0)
        assert not errors,errors
        page.close()
    # Synthetic geometry, never transmit an actual person's photograph to CI.
    page=browser.new_page(viewport={"width":390,"height":844},has_touch=True)
    page.route("**/portrait-mesh.html",lambda r:r.fulfill(content_type="text/html",body=Path("public/portrait-mesh.html").read_text()))
    page.route("**/vision_bundle.mjs",lambda r:r.fulfill(content_type="text/javascript",headers={"Access-Control-Allow-Origin":"*"},body="""
      export const FilesetResolver={forVisionTasks:()=>({})};
      const points=Array.from({length:468},(_,i)=>({x:(i%18)/18,y:Math.floor(i/18)/26,z:.1*Math.cos(i%18)}));
      points[1]={x:.5,y:.52,z:-.12};
      for(const [index,x,y] of [[33,.225,.43],[133,.35,.43],[159,.29,.4],[145,.29,.46],[362,.65,.43],[263,.775,.43],[386,.71,.4],[374,.71,.46]])points[index]={x,y,z:0};
      const links=[];
      for(let i=0;i<449;i++)if(i%18<17&&Math.floor(i/18)!==10)for(const start of [i,i+1,i+18,i+1,i+19,i+18])links.push({start});
      export const FaceLandmarker={FACE_LANDMARKS_TESSELATION:links,
        createFromOptions:()=>({detect:()=>({faceLandmarks:[points]}),close(){}})};
    """))
    page.goto("http://127.0.0.1:4174/brain-code-report.html?room&portrait",wait_until="networkidle")
    page.get_by_role("button",name="Mind Space",exact=True).click()
    slider=page.get_by_role("slider",name="Zoom through portrait into brain")
    expect(slider).to_be_visible(timeout=25000)
    page.wait_for_timeout(900)
    page.screenshot(path=str(out/"mind-portrait-390.png"))
    markers=page.locator(".mind-room canvas").first.evaluate("""canvas=>{
      const tile=document.createElement("canvas");tile.width=canvas.width;tile.height=canvas.height;
      const ctx=tile.getContext('2d');ctx.drawImage(canvas,0,0);
      const p=ctx.getImageData(0,0,tile.width,tile.height).data;
      const counts=[0,0,0,0];
      for(let i=0;i<p.length;i+=4){
        if(p[i]<30&&p[i+1]>220&&p[i+2]<30)counts[0]++;
        if(p[i]<30&&p[i+1]>220&&p[i+2]>220)counts[(i/4)%tile.width<tile.width/2?1:2]++;
        if(p[i]>220&&p[i+1]<30&&p[i+2]>220)counts[3]++;
      }
      return counts;
    }""")
    assert min(markers)>40,markers
    surface=page.locator(".mind-room canvas").first
    before=surface.evaluate("c=>c.toDataURL()")
    page.wait_for_timeout(650)
    assert surface.evaluate("c=>c.toDataURL()")!=before
    page.get_by_role("button",name="Pause motion").click()
    page.wait_for_timeout(450)
    still=surface.evaluate("c=>c.toDataURL()")
    page.wait_for_timeout(400)
    assert surface.evaluate("c=>c.toDataURL()")==still
    page.mouse.move(168,300)
    page.mouse.down()
    page.mouse.move(285,355,steps=4)
    page.mouse.up()
    page.wait_for_timeout(450)
    assert surface.evaluate("c=>c.toDataURL()")!=still
    page.get_by_role("button",name="Motion on").click()
    slider.press("ArrowRight")
    expect(slider).to_have_value("1")
    slider.press("End")
    expect(slider).to_have_count(0)
    page.get_by_role("button",name="Walk their world").click()
    page.wait_for_timeout(1800)
    assert page.locator(".mind-room header").bounding_box()["height"]<170
    assert page.locator(".mind-stick").bounding_box()["x"]+page.locator(".mind-stick").bounding_box()["width"]<page.locator(".mind-chapter").bounding_box()["x"]
    expect(surface).to_have_attribute("data-scene-labels","0")
    page.screenshot(path=str(out/"mind-landscape-390.png"))
    page.get_by_role("button",name="Next landmark").click()
    page.get_by_role("button",name="View evidence").click()
    expect(page.locator(".mind-room aside article")).to_be_visible()
    page.close()
    browser.close()

