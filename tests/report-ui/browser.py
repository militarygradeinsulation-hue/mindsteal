from pathlib import Path
from playwright.sync_api import sync_playwright, expect

out = Path("artifacts/report-ui")
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 1100})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:4174", wait_until="networkidle")
    for section, expected in [("conversion", "percent"), ("narrative", "claims"), ("process", "stages"), ("sources", "sources")]:
        area = page.locator("#" + section)
        area.get_by_role("button", name="Chart view", exact=True).click()
        expect(area.locator("[data-chart-kind]")).to_have_attribute("data-chart-kind", expected)
        expect(area.locator("svg")).to_be_visible()
        assert area.locator("svg").evaluate("(node) => getComputedStyle(node.querySelector('text')).fontFamily").startswith('"JetBrains Mono"')
        area.screenshot(path=str(out / (section + "-desktop.png")))
        if section == "conversion":
            assert area.locator("svg").get_attribute("aria-label") == "Horizontal bar chart of stated percentages"
            assert "100%" in area.locator("svg").text_content()
        if section == "narrative":
            assert area.locator("svg path").count() > 0
            area.locator("svg g[role=button]").nth(1).click()
            expect(area.locator("[aria-live=polite]").last).to_contain_text("not been verified")
        area.get_by_role("button", name="Return to full section").click()
    assert "JetBrains Mono" in page.locator("body").evaluate("(node) => getComputedStyle(node).fontFamily")
    for i, (title, message) in enumerate([
        ("Do you want help getting there?", "Only a few are truly willing to pay the price for what it takes."),
        ("Why not?", "Not using a CRM is a terrible decision."),
        ("Denial is a terrible thing.", "We’re not interested.")
    ]):
        page.locator("#qualification fieldset").nth(i).get_by_role("button", name="No", exact=True).click()
        dialog = page.get_by_role("dialog")
        expect(dialog.get_by_role("heading")).to_have_text(title)
        expect(dialog).to_contain_text(message)
        dialog.screenshot(path=str(out / ("popup-" + str(i + 1) + ".png")))
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator("#narrative").get_by_role("button", name="Chart view", exact=True).click()
    page.locator("#narrative").screenshot(path=str(out / "graph-mobile.png"))
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    assert not errors, errors
    browser.close()
print("PASS: actual SVG bar/donut/flow/connected charts, section switching, restored Mindprint fonts, three distinct No dialogs, mobile width.")
