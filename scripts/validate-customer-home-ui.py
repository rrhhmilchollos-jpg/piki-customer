#!/usr/bin/env python3
"""Finite local-only UI checks. All API calls are mocked; external traffic is blocked."""
import json
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:5183"
OUT = ROOT / "docs" / "customer-home-previews"
OUT.mkdir(parents=True, exist_ok=True)

def restaurant(name, category, opened=False):
    return {"id": "fixture-" + name, "name": name, "category": category, "cuisine": category, "locality": "Xàtiva", "postalCode": "46800", "availabilityStatus": "available", "listingType": "official_partner", "onboardingStatus": "approved", "isActive": True, "canOrder": opened, "isOpen": opened, "withinHours": opened, "reason": "open" if opened else "closed", "menu": [{"id": "fixture-dish", "name": "Producto offline", "description": "Solo fixture local", "price": 10}], "reviews": 0, "fee": 3.99, "etaMinutes": [25, 35] if opened else None, "paymentMethods": ["stripe"], "partnerProfile": {"regularHours": {}, "timeZone": "Europe/Madrid", "hourOverrides": []}}

CATALOG = [restaurant("Kazoku Xàtiva", "Japonesa"), restaurant("Eleven Burgers", "Hamburguesas", True), restaurant("Kings Tacos", "Mexicana"), restaurant("Mr Rooster", "Kebab"), restaurant("Alibaba Kebab", "Kebab", True)]
RESOLUTION = {"resolutionToken": "fixture-offline-postal", "city": "Xàtiva", "postalCode": "46800", "localityCode": "46145", "province": "Valencia/València", "label": "46800 · Xàtiva", "precision": "postal", "coverage": "address_required", "latitude": 38.99, "longitude": -.52}
REQUESTS = []

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", headless=True, args=["--no-sandbox"])
    for width, height in [(1440, 1000), (390, 844), (320, 750)]:
        context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1, service_workers="block")
        def intercept(route):
            request = route.request
            parsed = urlparse(request.url)
            if "/api/" in parsed.path:
                REQUESTS.append({"path": parsed.path, "method": request.method})
                assert "order.checkout" not in request.url and "tipCheckout" not in request.url, "Forbidden transaction"
                if "/api/trpc/" in parsed.path:
                    procedures = parsed.path.split("/api/trpc/")[1].split(",")
                    data = []
                    for procedure in procedures:
                        value = CATALOG if procedure == "catalog.list" else None if procedure == "auth.me" else []
                        data.append({"result": {"data": {"json": value}}})
                    route.fulfill(status=200, content_type="application/json", body=json.dumps(data)); return
                if parsed.path.endswith("/expansion/resolve"):
                    route.fulfill(status=200, content_type="application/json", body=json.dumps({"results": [RESOLUTION], "source": "fixture"})); return
                if parsed.path.endswith("/payments/status"):
                    route.fulfill(status=200, content_type="application/json", body='{"cashPaymentsEnabled":false}'); return
                route.fulfill(status=200, content_type="application/json", body='{"partners":[],"announcements":[],"restaurants":[]}'); return
            if parsed.hostname not in ["localhost", "127.0.0.1"]:
                route.abort(); return
            route.continue_()
        context.route("**/*", intercept)
        page = context.new_page()
        page.goto(URL, wait_until="networkidle")
        page.wait_for_selector("#restaurantes article")
        assert page.locator("h1").count() == 1
        assert "sin pagar de más" in page.locator("h1").inner_text()
        assert page.locator("[data-home-partners]").count() == 0
        assert page.locator(".home-partner-card").count() == 0
        assert "Antojos con nombre propio." not in page.locator("body").inner_text()
        assert page.locator("[data-home-quick-search]").count() == 0
        assert page.locator(".native-featured-dishes").count() == 0
        assert page.get_by_role("button", name="Todo", exact=True).count() == 0
        assert page.get_by_text("Sushi, arroz y tempura", exact=True).count() == 0
        categories = page.get_by_role("group", name="Tipos de comida")
        assert categories.count() == 1
        for label in ["Burgers", "Sushi", "Tacos", "Pizza", "Kebab"]:
            assert categories.get_by_role("button", name=label, exact=True).count() == 1
        assert "Únete al Club PIKI" in page.locator("[data-customer-newsletter]").inner_text()
        assert page.locator("#restaurantes article").count() == 5
        catalogue_text = page.locator("#restaurantes").inner_text()
        assert all(name in catalogue_text for name in ["Kazoku Xàtiva", "Eleven Burgers", "Kings Tacos", "Mr Rooster", "Alibaba Kebab"])
        assert "Kazoku Algemesí" not in catalogue_text
        assert "Cerrado ahora" in page.locator("#restaurantes").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        for image in page.locator('img[src*="/images/home/"]').all():
            if not image.is_visible():
                continue
            image.scroll_into_view_if_needed()
            image.evaluate("i => i.decode()")
        page.evaluate("window.scrollTo(0, 0)")
        assert page.evaluate("Array.from(document.images).filter(i=>i.getClientRects().length && i.getAttribute('src')?.includes('/images/home/')).every(i=>i.complete && i.naturalWidth>0)")
        page.screenshot(path=str(OUT / f"home-{width}.png"), full_page=True)
        if width == 390:
            for key, expected in [("Burgers", ["Eleven Burgers"]), ("Sushi", ["Kazoku Xàtiva"]), ("Tacos", ["Kings Tacos"]), ("Kebab", ["Alibaba Kebab", "Mr Rooster"])]:
                page.get_by_role("group", name="Tipos de comida").get_by_role("button", name=key).click()
                actual = page.locator("#restaurantes article h3").all_text_contents()
                assert sorted(actual) == sorted(expected), (key, actual)
                if key == "Sushi": assert "Cerrado ahora" in page.locator("#restaurantes").inner_text()
            page.get_by_role("group", name="Tipos de comida").get_by_role("button", name="Pizza").click()
            assert page.locator("#restaurantes article").count() == 0
            assert "No hay restaurantes" in page.locator("#restaurantes").inner_text()
            page.get_by_role("button", name="Ver todo", exact=True).click()
            page.locator("#expansion-query").fill("46800")
            page.get_by_role("button", name="Consultar delivery", exact=True).click()
            page.get_by_text("Consulta las opciones de delivery disponibles en Xàtiva", exact=True).wait_for()
            assert "no confirma el reparto a tu puerta" in page.locator("[data-home-hero]").inner_text()
            assert page.locator("[data-piki-sensitive-activity='true']").count() == 0
            page.screenshot(path=str(OUT / "home-postal-390.png"), full_page=True)
        print(f"PASS viewport {width}x{height}: no discovery block/cards, live catalogue, no overflow, food images loaded", flush=True)
        context.close()
    context = browser.new_context(viewport={"width":390,"height":844}, java_script_enabled=False, service_workers="block")
    context.route("**/*", lambda route: route.continue_() if urlparse(route.request.url).hostname in ["127.0.0.1", "localhost"] else route.abort())
    page = context.new_page(); page.goto(URL, wait_until="networkidle")
    assert "sin pagar de más" in page.locator("h1").inner_text()
    assert page.locator("[data-home-partners]").count() == 0
    assert page.locator(".home-partner-card").count() == 0
    assert "Antojos con nombre propio." not in page.locator("body").inner_text()
    assert "PIKI no es un simple directorio" not in page.locator("body").inner_text()
    page.screenshot(path=str(OUT / "home-no-js-390.png"), full_page=True)
    page.goto(URL + "/como-funciona/index.html", wait_until="networkidle")
    assert "PIKI no es un simple directorio de restaurantes" in page.locator("body").inner_text()
    assert page.locator('link[rel="canonical"]').get_attribute("href") == "https://pikidelivery.com/como-funciona"
    assert page.locator("#app").count() == 1
    print("PASS no-JS production HTML: new home, institutional route, canonical and app instructions", flush=True)
    context.close(); browser.close()
print(f"PASS {len(REQUESTS)} API requests intercepted; no real orders, payments, personal data or external API traffic", flush=True)
with Image.open(OUT / "home-390.png") as image:
    image.crop((0, 0, 390, 1000)).save(OUT / "home-mobile-hero.webp", "WEBP", quality=90, method=6)
for source in OUT.glob("*.png"):
    with Image.open(source) as image:
        image.save(source.with_suffix(".webp"), "WEBP", quality=88, method=6)
    source.unlink()
print("PASS screenshots compressed to WebP; mobile hero inspection crop saved", flush=True)
