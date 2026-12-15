"""Permanent Mindprint featured-link browser regression.

Run against an already-running local app:
    python3 tests/featured-reports-browser.py

Four public examples must open without gate access, a private shared-report
record, or a Firecrawl scan on initial navigation.
"""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

OUTPUT = Path("/tmp/browser/featured-reports")
PUBLIC_SLUGS = [
    "alex-hormozi", "codie-sanchez", "gary-vaynerchuk", "justin-welsh",
]
EXPECTED_NAMES = [
    "Alex Hormozi", "Codie Sanchez", "Gary Vaynerchuk", "Justin Welsh",
]

async def verify(playwright, width, height):
    browser = await playwright.chromium.launch(headless=True)
    page = await browser.new_page(viewport={"width": width, "height": height})
    page.set_default_navigation_timeout(90000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    await page.goto("http://localhost:8080/", wait_until="domcontentloaded")
    await page.get_by_role("heading", name="Mindprint Dossiers").wait_for()
    cards = page.locator('a[aria-label^="View public Mindprint example for "]')
    await expect(cards).to_have_count(4)
    names = await cards.locator("h3").all_text_contents()
    assert [name.strip() for name in names] == EXPECTED_NAMES
    paths = await cards.evaluate_all(
        "(items) => items.map(item => new URL(item.href).pathname)"
    )
    assert paths == ["/examples/" + slug for slug in PUBLIC_SLUGS]
    assert all("/shared-intel/" not in path for path in paths)

    # Phone viewports can leave the last lazy image outside the fetch area.
    # Checking an empty image list would also let four broken portraits pass.
    for card in await cards.all():
        await card.scroll_into_view_if_needed()
        await expect(card.locator("img")).to_have_js_property("complete", True, timeout=30000)
        await expect(card.locator("img")).not_to_have_js_property("naturalWidth", 0, timeout=30000)
        await expect(card.locator("img")).to_have_count(1)
    await cards.first.scroll_into_view_if_needed()
    await cards.first.screenshot(path=str(OUTPUT / f"featured-first-{width}.png"))

    for path, name in zip(paths, EXPECTED_NAMES):
        await page.goto("http://localhost:8080" + path, wait_until="domcontentloaded")
        await expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()
        await expect(page.get_by_role("heading", name="Published professional overview")).to_be_visible()
        await expect(page.get_by_role("heading", name="Six research lenses")).to_be_visible()
        await expect(page.get_by_role("button", name="Load live Intel report")).to_be_visible()
        assert await page.get_by_role("heading", name="Report unavailable", exact=True).count() == 0
        assert "/unlock" not in page.url
        assert not await page.evaluate("document.documentElement.scrollWidth > innerWidth")
        # Back-to-home navigation must not remove the public example.
        await page.get_by_role("link", name="Mindprint", exact=True).click()
        await page.wait_for_url("http://localhost:8080/")
        await page.get_by_role("heading", name="Mindprint Dossiers").wait_for()

    assert not errors, errors
    print(f"{width}px: four permanent examples, thumbnails, and no gate/scan navigation passed")
    await browser.close()

async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as playwright:
        await verify(playwright, 1280, 1800)
        await verify(playwright, 390, 844)

asyncio.run(main())
