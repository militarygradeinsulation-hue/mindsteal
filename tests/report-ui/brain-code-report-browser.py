from pathlib import Path
from playwright.sync_api import sync_playwright, expect

out = Path("artifacts/report-ui")
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch()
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
        expect(brain.locator("canvas")).to_be_visible()
        inspector = brain.get_by_role("complementary", name="Selected brain evidence")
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
    browser.close()
