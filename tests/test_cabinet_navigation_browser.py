"""Check cabinet navigation without a real login or network access."""
import shutil
import unittest
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://tk-clan.ru"


class NavigationTest(unittest.TestCase):
    def test_visit_and_reopen(self):
        replies = {
            "dashboard": {"member": {"first_name": "Test"}, "script": {"version": "1.18.323"}},
            "clan-shop": {"participants": []},
            "clan-shop/history": {"items": []},
            "activity": {"players": [], "days": ["2026-12-14"], "week": "2026-12-14", "notice": ""},
            "maps": {"maps": []},
            "district-rankings": {"schema_version": 1, "districts": [], "top_king": {"districts": []}},
            "district-plan": {"schema_version": 1, "groups": [], "pending": []},
            "rewards": {"target": {}, "targets": [], "rows": [], "preview": ""},
            "site-stats": {"total_views": 42},
        }
        errors = []

        def serve(route):
            req = route.request
            url = urlsplit(req.url)
            if url.hostname == "tk-clan.ru":
                path = (ROOT / url.path.lstrip("/")).resolve()
                if path.is_dir():
                    path = path / "index.html"
                if ROOT in path.parents and path.is_file() and path.suffix in [".js", ".css", ".html"]:
                    return route.fulfill(path=path)
            if url.hostname == "hk-api.tk-clan.ru" and url.path.startswith("/api/v1/cabinet/"):
                key = url.path.removeprefix("/api/v1/cabinet/")
                headers = {"Access-Control-Allow-Origin": SITE,
                           "Access-Control-Allow-Headers": "content-type,authorization"}
                if req.method == "OPTIONS":
                    return route.fulfill(status=204, headers=headers)
                if key == "script" and req.method == "GET":
                    return route.fulfill(body="// @version      1.18.323\n", headers=headers)
                if key in replies and req.method == ("POST" if key == "site-stats" else "GET"):
                    return route.fulfill(json=replies[key], headers=headers)
                errors.append((req.method, key))
            route.abort()

        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium") or None,
                                         headless=True, args=["--no-sandbox"])
            page = browser.new_page(viewport={"width": 390, "height": 844})
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route("**/*", serve)
            page.add_init_script("localStorage.setItem('tk_clan_cabinet_session','test')")
            page.goto(SITE + "/cabinet/")
            current = ROOT / "baseline/topking/HamsterKingMobile.current.user.js"
            version = current.read_text().split("@version", 1)[1].splitlines()[0].strip()
            expect(page.locator("#script-version")).to_have_text(version)
            with page.expect_download(timeout=5000) as pending:
                page.locator("#download").click()
            self.assertTrue(pending.value.path().read_bytes() == current.read_bytes())
            for tab in ("overview", "players", "clan-shop", "activity", "rewards",
                        "maps", "districts", "install", "site-stats"):
                page.locator(f'.cab-tabs [data-cab-tab="{tab}"]').click(timeout=4000)
                panel = page.locator(f'[data-cab-panel="{tab}"]')
                expect(panel).to_be_visible()
                page.wait_for_load_state("networkidle")
                self.assertNotIn("Не удалось загрузить", panel.inner_text(), tab)
            expect(page.locator("#site-stats-total")).to_have_text("42")
            self.assertEqual(errors, [])
            page.reload()
            expect(page.locator('[data-cab-panel="site-stats"]')).to_be_visible(timeout=2200)
            expect(page.locator("#site-stats-total")).to_have_text("42")
            self.assertEqual(errors, [])
            # The weekly queue includes awards that do not come from contribution points.
            cycle = 1796731200
            next_cycle = cycle + 604800
            member = dict(points=100, goal=100, district=[100, 0], ksp=120, score=50,
                          parts=[30, 10, 10], reason=[])
            replies["weekly-gifts"] = dict(
                cycle=cycle, at=cycle, cycles=[cycle, next_cycle], ready=[cycle], priority=[],
                passed=1, rows=[dict(member, name="A", rank=1, gifts=1),
                                dict(member, name="B", rank=2, gifts=0)],
                queue=[["A", "За участие"], ["B", "Офицерский фонд"]] +
                      [["Союзники", "Другому клану"]] * 4 + [["Резерв", "Офицерский фонд"]] * 66 +
                      [["A", "Офицерский фонд"], ["A", "Из резерва"]] +
                      [["Резерв", "Офицерский фонд"]] * 10)
            page.locator('[data-cab-tab="weekly-gifts"]').click()
            expect(page.locator(".wg-figures b")).to_have_text(["84", "4", "4"])
            page.locator('[data-day="6"]').click()
            expect(page.locator(".wg-list li").first).to_contain_text("За неделю — 3")
            page.locator('[data-wg="scores"]').click()
            gifts = page.locator("#wg-members summary .wg-tag b")
            expect(gifts).to_have_text(["3 🎁", "1 🎁"])
            page.locator("#wg-members summary").first.click()
            self.assertEqual(page.locator("#wg-members p").first.inner_text().count("22.12"), 2)
            page.locator("#wg-filter").select_option("zero")
            expect(gifts).to_have_count(0)
            replies["weekly-gifts"].update(
                cycle=next_cycle, preview=True,
                queue=[["A", "За участие"], ["Резерв", "Офицерский фонд"],
                       ["Не распределено", "Нет допущенных"], ["Союзники", "Другому клану"]])
            page.locator("#wg-cycle").select_option(str(next_cycle))
            expect(gifts).to_have_text(["1 🎁", "0 🎁"])
            expect(page.locator(".wg-figures b")).to_have_text(["4", "1", "1"])
            expect(page.locator("#wg-body")).to_contain_text("В резерве — 1 · Без назначения — 1")
            self.assertEqual(errors, [])
            browser.close()
