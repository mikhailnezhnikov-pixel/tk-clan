"""Public snapshot behaviour with local pages and intercepted API calls."""
import shutil
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://tk-clan.ru"


class SnapshotTest(unittest.TestCase):
    def test_snapshot_status_and_tab_race(self):
        stale = True
        delayed, errors = [], []

        def serve(route):
            url = urlsplit(route.request.url)
            if url.hostname == "tk-clan.ru":
                path = (ROOT / url.path.lstrip("/")).resolve()
                if path.is_dir():
                    path = path / "index.html"
                if ROOT in path.parents and path.is_file() and path.suffix in [".html", ".js", ".css"]:
                    return route.fulfill(path=path)
            if url.hostname == "hk-api.tk-clan.ru":
                data = dict(ok=True, stale=stale, updated_at=1797080587)
                if url.path.endswith("/ratings"):
                    kind = parse_qs(url.query)["kind"][0]
                    data.update(kind=kind, rows=[dict(name=kind, rank=1, value=20)])
                    if kind == "power":
                        delayed.append((route, data))
                        return
                elif url.path.endswith("/clan-war"):
                    data.update(active=False, war=None)
                else:
                    return route.abort()
                return route.fulfill(json=data, headers={"Access-Control-Allow-Origin": SITE})
            route.abort()

        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium") or None,
                                         headless=True, args=["--no-sandbox"])
            page = browser.new_page(locale="ru-RU", viewport={"width": 390, "height": 844})
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("**/*", serve)
            page.goto(SITE + "/ratings/")
            page.evaluate("TopKingI18n.apply('ru')")
            expect(page.locator("#status")).to_contain_text("устарели")
            page.evaluate("TopKingI18n.apply('en')")
            expect(page.locator("#status")).to_contain_text("Outdated")
            page.locator('[data-kind="power"]').click()
            stale = False
            page.locator('[data-kind="clans"]').click()
            expect(page.locator("#rows")).to_contain_text("clans")
            route, data = delayed.pop()
            route.fulfill(json=data, headers={"Access-Control-Allow-Origin": SITE})
            page.wait_for_load_state("networkidle")
            expect(page.locator("#rows")).to_contain_text("clans")
            expect(page.locator("#status")).to_have_class("status good")
            stale = True
            page.goto(SITE + "/wars/")
            page.evaluate("TopKingI18n.apply('ru')")
            expect(page.locator("#war-freshness")).to_be_visible()
            expect(page.locator("#war-freshness")).to_contain_text("устарели")
            stale = False
            page.evaluate("load()")
            expect(page.locator("#war-freshness")).to_be_hidden()
            self.assertEqual(errors, [])
            browser.close()
