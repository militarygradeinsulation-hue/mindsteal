from pathlib import Path
from playwright.sync_api import sync_playwright
from pypdf import PdfReader
from io import BytesIO

out = Path("artifacts/report-ui/resume")
out.mkdir(parents=True, exist_ok=True)
names = ["ATS Classic", "Heritage Serif", "Cobalt Impact", "Linen Portfolio", "Mono Ledger", "Copper Noir", "Architect"]
ids = ["classic","heritage","cobalt","linen","ledger","copper","architect"]
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1100}, accept_downloads=True)
    page.goto("http://127.0.0.1:4174/resume.html")
    page.get_by_role("heading",name="Design & format").wait_for()
    frame = page.frame_locator('iframe[title="Your formatted resume"]')
    for name, key in zip(names, ids):
        page.get_by_role("button",name=name,exact=False).click()
        frame.locator("article.r-"+key).wait_for()
        assert "Northline Studio" in frame.locator("article").inner_text()
        assert "Example University" in frame.locator("article").inner_text()
        frame.locator("article").screenshot(path=str(out/(key+".png")))
        if key == "linen":
            assert page.get_by_text("Add optional portrait").is_visible()
    page.get_by_label("Resume writing structure").select_option("education")
    page.get_by_role("button",name="ATS Classic",exact=False).click()
    frame.locator("article.r-classic").wait_for()
    headings = frame.locator("h2").all_text_contents()
    assert headings.index("Education") < headings.index("Experience")
    with page.expect_download() as download:
        page.get_by_role("button",name="ATS text",exact=True).click()
    path = download.value.path()
    assert "EDUCATION" in path.read_text(encoding="utf-8")
    page.screenshot(path=str(out/"studio.png"),full_page=True)
    page.get_by_role("button",name="Long draft").click()
    frame.get_by_text("Project Lead · Example 11 · 2015–2017").wait_for()
    page.get_by_label("Resume writing structure").select_option("chronological")
    for name,key in zip(names,ids):
        page.get_by_role("button",name=name,exact=False).click()
        frame.locator("article.r-"+key).wait_for()
        src=page.locator('iframe[title="Your formatted resume"]').get_attribute("srcdoc")
        doc=browser.new_page(viewport={"width":816,"height":1056})
        doc.set_content(src)
        pdf=doc.pdf(prefer_css_page_size=True,print_background=True)
        reader=PdfReader(BytesIO(pdf))
        extracted=" ".join(" ".join(x.extract_text() or "" for x in reader.pages).split())
        assert "Example 11" in extracted, key+" omitted later experience"
        assert "Project Management Certificate" in extracted, key+" omitted credentials"
        assert len(reader.pages)>1, key+" did not paginate"
        (out/(key+"-long.pdf")).write_bytes(pdf)
        doc.close()
    browser.close()
