#!/usr/bin/env python3
"""Finite, offline UI regression: launches its own Vite and Chromium, never an API/order.
Run from the repository root: python3 scripts/test-customer-product-browser.py
"""
import base64
import json
import os
import subprocess
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get("PIKI_PRODUCT_EVIDENCE_DIR", "/tmp/piki-customer-product-evidence"))
OUT.mkdir(parents=True, exist_ok=True)
URL = "http://127.0.0.1:4318/scripts/fixtures/customer-product.html"
results = []
errors = []
blocked = []
def capture(page, path):
    # Capture the real Chromium viewport without Playwright waiting for third-party fonts.
    session = page.context.new_cdp_session(page)
    response = session.send("Page.captureScreenshot", {"format": "png", "fromSurface": True, "captureBeyondViewport": False})
    path.write_bytes(base64.b64decode(response["data"]))
    session.detach()

with (OUT / "vite.log").open("w") as log:
    server = subprocess.Popen([str(ROOT / "node_modules/.bin/vite"), "--config", "scripts/vite.customer-product.config.mjs"], cwd=ROOT, stdout=log, stderr=subprocess.STDOUT)
    try:
        for _ in range(120):
            if server.poll() is not None:
                raise RuntimeError("Fixture server exited; inspect vite.log")
            try:
                if urllib.request.urlopen(URL, timeout=1).status == 200:
                    break
            except Exception:
                time.sleep(0.5)
        else:
            raise RuntimeError("Fixture server did not start")
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path="/usr/bin/chromium", headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
            for width, height in [(320, 640), (390, 844), (430, 932), (1440, 1000), (390, 480)]:
                context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1, is_mobile=width < 600, has_touch=width < 600)
                page = context.new_page()
                page.on("pageerror", lambda error: errors.append(str(error)))
                def route_request(route):
                    if route.request.url.startswith("http://127.0.0.1:4318/"):
                        route.continue_()
                    else:
                        blocked.append(route.request.url)
                        route.abort()
                page.route("**/*", route_request)
                page.goto(URL)
                dialog = page.get_by_role("dialog")
                expect(dialog).to_be_visible()
                cta = page.get_by_role("button", name="Añadir ·", exact=False)
                expect(cta).to_be_disabled()
                page.locator('.product-customizer-hero img').wait_for(state="visible")
                page.wait_for_function("Array.from(document.querySelectorAll('.product-customizer-hero img')).every(i => i.complete && i.naturalWidth > 0)")
                capture(page, OUT / f"product-{width}x{height}-top.png")
                before = page.locator('.product-customizer-footer').bounding_box()
                box = dialog.bounding_box()
                if width < 600:
                    assert abs(box['width'] - width) <= 1, box
                    assert abs(box['x']) <= 1, box
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Horizontal document overflow"
                assert before['y'] + before['height'] <= height + 1, "Footer below viewport"
                assert page.locator('.product-customizer-close').bounding_box()['y'] >= 0
                page.locator('input[value="zero"]').check()
                expect(cta).to_be_enabled()
                expect(cta).to_contain_text("10,21")
                expect(page.locator('input[value="paused"]')).to_be_disabled()
                page.get_by_role('button', name='Sumar cantidad').click()
                expect(cta).to_contain_text("20,42")
                page.locator('input[value="fries"]').check()
                expect(cta).to_contain_text("24,42")
                page.locator('input[value="mayo"]').check()
                expect(page.locator('input[value="ketchup"]')).to_be_disabled()
                page.locator('input[value="mayo"]').uncheck()
                expect(page.locator('input[value="ketchup"]')).to_be_enabled()
                textarea = page.get_by_label('¿Alguna instrucción para el restaurante? (ej. sin cebolla, salsa aparte...)')
                textarea.fill('sin cebolla, salsa aparte')
                page.locator('.product-customizer-scroll').evaluate('(el) => { el.scrollTop = el.scrollHeight; }')
                page.wait_for_timeout(100)
                after = page.locator('.product-customizer-footer').bounding_box()
                assert abs((before['y'] + before['height']) - (after['y'] + after['height'])) <= 1, "Footer bottom moved with options"
                assert after['y'] + after['height'] <= height + 1, "Footer clipped after scroll"
                assert page.locator('.product-customizer-scroll').evaluate('(el) => el.scrollWidth <= el.clientWidth + 1'), "Options overflow horizontally"
                capture(page, OUT / f"product-{width}x{height}-notes.png")
                broken = page.locator('.product-customizer-option img').evaluate_all('(images) => images.filter(i => i.complete && i.naturalWidth === 0).map(i => i.src)')
                assert not broken, broken
                cta.click()
                expect(dialog).not_to_be_visible()
                payload = json.loads(page.get_by_test_id('saved').text_content())
                assert payload['quantity'] == 2
                assert payload['notes'] == 'sin cebolla, salsa aparte'
                assert payload['selections'] == [{'groupId':'drink','optionIds':['zero']},{'groupId':'extras','optionIds':['fries']}]
                results.append({"viewport": {"width": width, "height": height}, "fullWidthSheet": width >= 600 or abs(box['width'] - width) <= 1, "fixedVisibleFooter": True, "noHorizontalOverflow": True, "liveTotal": "24,42 €", "savedPayload": payload, "brokenImages": broken})
                context.close()
            browser.close()
        assert not errors, errors
        # CSS font imports may be blocked; no application/API requests are allowed.
        assert not any('/api/' in url for url in blocked), blocked
        (OUT / "responsive-results.json").write_text(json.dumps({"passed": True, "results": results, "browserErrors": errors, "externalRequestsBlocked": blocked}, ensure_ascii=False, indent=2) + "\n")
        print(json.dumps({"passed": True, "viewports": len(results), "evidence": str(OUT)}, ensure_ascii=False), flush=True)
    finally:
        server.terminate()
        try:
            server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait(timeout=5)
