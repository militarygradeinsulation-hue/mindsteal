"""Public example/navigation regression: python3 tests/featured-reports-browser.py.
Uses the running app and approved public reports only; never starts a scan.
"""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

OUTPUT = Path('/tmp/browser/featured-reports')

async def verify(playwright, width, height):
    browser = await playwright.chromium.launch(headless=True)
    page = await browser.new_page(viewport={'width': width, 'height': height})
    page.set_default_navigation_timeout(90000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    await page.goto('http://localhost:8080/', wait_until='domcontentloaded')
    section = page.locator('section[aria-labelledby="public-examples-heading"]')
    await section.wait_for()
    await section.scroll_into_view_if_needed()
    cards = section.locator('a')
    assert await cards.count() == 4
    names = await cards.locator('h3').all_text_contents()
    for _ in range(3):
        if not any('Explore Mindprint' in name for name in names):
            break
        await page.reload(wait_until='domcontentloaded')
        await section.wait_for()
        await section.scroll_into_view_if_needed()
        names = await cards.locator('h3').all_text_contents()
    assert [name.strip() for name in names] == ['Alex Hormozi', 'Codie A. Sanchez', 'Gary Vaynerchuk', 'Justin Welsh']
    await page.wait_for_function('''() => [...document.querySelectorAll('section[aria-labelledby="public-examples-heading"] a')].every(a => a.querySelector('img')?.naturalWidth > 0)''')
    paths = await cards.evaluate_all('(cards) => cards.map(a => new URL(a.href).pathname)')
    assert len(set(paths)) == 4
    # Force one primary-photo error; verify the next face source loads.
    await page.wait_for_timeout(2000)
    primary = await cards.first.locator('img').get_attribute('src')
    await cards.first.locator('img').dispatch_event('error')
    await page.wait_for_function('''old => { const img = document.querySelector('section[aria-labelledby="public-examples-heading"] a img'); return img && img.src !== old && img.naturalWidth > 0; }''', arg=primary)
    await section.screenshot(path=str(OUTPUT / f'cards-{width}.png'))
    for index, path in enumerate(paths):
        await page.goto('http://localhost:8080' + path, wait_until='domcontentloaded')
        nav = page.get_by_role('navigation', name='Shared report views')
        for _ in range(2):
            if not await page.get_by_role('heading', name='Report unavailable', exact=True).count():
                break
            await page.reload(wait_until='domcontentloaded')
        await nav.wait_for()
        await page.wait_for_timeout(1500)
        for view in ['Quick Report', 'Full Report', 'Intel Report']:
            selector = nav.get_by_role('button', name=view, exact=True)
            await selector.click()
            await expect(selector).to_have_attribute('aria-pressed', 'true')
            home = nav.get_by_role('link', name='Back to homepage', exact=True)
            assert await home.is_visible()
            assert await home.get_attribute('href') == '/'
            assert '/unlock' not in page.url
            assert not await page.get_by_role('heading', name='Report unavailable', exact=True).count()
            if index == 0:
                await nav.screenshot(path=str(OUTPUT / f'nav-{width}-{view.split()[0]}.png'))
            # Exercise return and normal browser back without deleting the report.
            await home.click()
            await page.wait_for_url('http://localhost:8080/')
            await page.go_back(wait_until='domcontentloaded')
            await nav.wait_for()
            await page.wait_for_timeout(1500)
        assert not await page.evaluate('document.documentElement.scrollWidth > innerWidth')
    assert not errors, errors
    print(f'{width}px: four real loaded faces, fallback, all 12 report views and homepage/browser-back navigation passed')
    await browser.close()

async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as playwright:
        await verify(playwright, 1280, 1800)
        await verify(playwright, 390, 844)

asyncio.run(main())