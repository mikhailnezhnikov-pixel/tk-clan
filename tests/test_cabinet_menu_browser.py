"""One cabinet menu on desktop, mobile and in the Telegram shell. No external traffic."""
import shutil
import unittest
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://tk-clan.ru"
API = "https://hk-api.tk-clan.ru/api/v1/cabinet/"


class CabinetMenuTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path=shutil.which("chromium") or None,
                                              headless=True, args=["--no-sandbox"])

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.calls = []
        self.errors = []
        self.member = {"telegram_id": "123", "support_owner": False}
        self.page = self.browser.new_page(viewport={"width": 1280, "height": 800})
        self.page.set_default_timeout(4000)
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.route("**/*", self.serve)
        self.page.add_init_script("localStorage.setItem('tk_clan_cabinet_session','fixture')")
        self.menu = self.page.locator('[data-cab-group="sections"]')
        self.more = self.page.locator("[data-cab-more]")
        self.main = self.page.locator('[data-cab-group="main"] button:visible')

    def tearDown(self):
        self.page.close()
        self.assertEqual(self.errors, [])

    def serve(self, route):
        url = urlsplit(route.request.url)
        if url.hostname == "tk-clan.ru":
            path = (ROOT / url.path.lstrip("/")).resolve()
            if path.is_dir():
                path = path / "index.html"
            if ROOT in path.parents and path.is_file() and path.suffix in [".js", ".css", ".html"]:
                return route.fulfill(path=path)
        if route.request.url.startswith(API):
            headers = {"Access-Control-Allow-Origin": SITE,
                       "Access-Control-Allow-Headers": "content-type,authorization"}
            if route.request.method == "OPTIONS":
                return route.fulfill(status=204, headers=headers)
            key = url.path.split("/")[-1]
            self.calls.append(key)
            replies = {
                "dashboard": {"member": self.member},
                "login": {"ok": True, "token": "mini-fixture"},
                "support-confirmations": {"ok": True, "rows": []},
                "rewards": {"target": {}, "targets": [], "rows": [], "preview": ""},
                "clan-shop": {"participants": []},
                "history": {"items": []},
            }
            if key == "maps":
                return route.fulfill(status=403, json={"error": "maps_access_denied"}, headers=headers)
            if key in replies:
                return route.fulfill(json=replies[key], headers=headers)
            self.errors.append(key)
        route.abort()

    def tab(self, key):
        return self.page.locator(f'[data-cab-tab="{key}"]')

    def test_one_row_and_disclosure(self):
        page = self.page
        page.goto(SITE + "/cabinet/?tab=players")
        expect(page.locator('[data-cab-panel="players"]')).to_be_visible()
        expect(self.more).to_have_class("cab-more active")
        expect(self.menu).to_be_hidden()
        self.more.press("ArrowDown")
        expect(self.tab("players")).to_be_focused()
        expect(self.tab("players")).to_have_attribute("aria-current", "page")
        page.keyboard.press("Escape")
        expect(self.more).to_be_focused()
        expect(self.more).to_have_attribute("aria-expanded", "false")
        self.more.click()
        page.locator(".cabinet-head h1").click()
        expect(self.menu).to_be_hidden()
        self.assertEqual(self.calls, ["dashboard"])
        for width, height in [(1440, 900), (681, 650), (680, 630), (390, 840),
                              (320, 568), (812, 390), (360, 640)]:
            page.set_viewport_size({"width": width, "height": height})
            expected = ["Обзор", "Карты", "Округа"] + (["Clan Shop"] if width > 680 else []) + ["Банк"]
            expect(self.main).to_have_text(expected)
            buttons = page.locator(".cab-tabs button:visible")
            self.assertTrue(buttons.evaluate_all("""items => items.every(node =>
                node.getBoundingClientRect().top === items[0].getBoundingClientRect().top &&
                node.scrollWidth <= node.clientWidth+1 && node.getBoundingClientRect().right <= innerWidth)"""))
            before = page.locator('[data-cab-panel="players"]').evaluate("el=>el.offsetTop")
            self.more.click()
            expect(self.menu).to_be_visible()
            expect(page.locator(".cab-tabs [data-cab-tab]:visible")).to_have_count(11)
            expect(self.tab("support")).to_be_hidden()
            self.assertTrue(self.menu.evaluate("""el => {
                const r=el.getBoundingClientRect();
                return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
            }"""), width)
            self.assertEqual(before, page.locator('[data-cab-panel="players"]').evaluate("el=>el.offsetTop"))
            self.more.click()
        self.more.click()
        self.tab("rewards").click()
        expect(self.more).to_be_focused()
        expect(self.menu).to_be_hidden()
        expect(page.locator('[data-cab-panel="rewards"]')).to_be_visible()
        self.assertEqual(self.calls, ["dashboard", "rewards"])
        page.reload()
        expect(page.locator('[data-cab-panel="rewards"]')).to_be_visible()
        self.assertEqual(self.calls.count("rewards"), 2)

    def test_moving_shop_keeps_selection_and_language(self):
        page = self.page
        page.goto(SITE + "/cabinet/?tab=clan-shop")
        expect(self.tab("clan-shop")).to_be_visible()
        page.set_viewport_size(dict(width=375, height=800))
        expect(self.tab("clan-shop")).to_be_hidden()
        expect(self.more).to_have_class("cab-more active")
        self.more.click()
        page.evaluate("window.TopKingCabinetI18n.apply('en')")
        expect(self.more).to_have_text("More")
        expect(self.tab("players")).to_have_text("Statistics")
        expect(self.tab("clan-shop")).to_have_attribute("aria-current", "page")
        page.set_viewport_size(dict(width=900, height=450))
        expect(self.menu).to_be_hidden()
        expect(self.more).not_to_have_class("cab-more active")
        expect(self.tab("clan-shop")).to_be_visible()
        expect(page.locator('[data-cab-panel="clan-shop"]')).to_be_visible()
        self.assertEqual(self.calls.count("clan-shop"), 1)

    def test_permission_changes_and_old_urls(self):
        page = self.page
        page.goto(SITE + "/cabinet/?tab=support")
        expect(page.locator('[data-cab-panel="overview"]')).to_be_visible()
        self.more.click()
        expect(self.tab("support")).to_be_hidden()
        self.assertNotIn("support-confirmations", self.calls)
        self.member["support_owner"] = True
        page.evaluate("loadDashboard()")
        expect(self.tab("support")).to_be_visible()
        self.tab("support").click()
        expect(page.locator('[data-cab-panel="support"]')).to_be_visible()
        self.member["support_owner"] = False
        page.evaluate("loadDashboard()")
        expect(page.locator('[data-cab-panel="overview"]')).to_be_visible()
        self.more.click()
        expect(self.tab("support")).to_be_hidden()
        self.assertEqual(self.calls.count("support-confirmations"), 1)
        page.goto(SITE + "/cabinet/?tab=maps")
        expect(self.tab("overview")).to_have_attribute("aria-current", "page")
        expect(self.tab("maps")).to_be_hidden()
        self.assertEqual(self.calls.count("maps"), 1)

    def test_missing_optional_script_does_not_break_navigation(self):
        page = self.page
        page.route("**/cabinet/rewards.js*", lambda route: route.abort())
        page.goto(SITE + "/cabinet/?tab=rewards")
        expect(page.locator('[data-cab-panel="rewards"]')).to_contain_text("Обновите страницу")
        self.tab("overview").click()
        expect(page.locator('[data-cab-panel="overview"]')).to_be_visible()
        self.assertEqual(self.calls, ["dashboard"])

    def test_telegram_back_closes_menu_before_leaving_panel(self):
        page = self.page
        page.set_viewport_size({"width": 360, "height": 720})
        page.add_init_script("""window.Telegram={WebApp:{
            initData:'fixture', ready(){}, expand(){},
            BackButton:{onClick(fn){window.back=fn},show(){window.shown=true},hide(){window.shown=false}}
        }}""")
        page.goto(SITE + "/cabinet/?miniapp=1")
        expect(self.main).to_have_text(["Профиль", "Магазин", "Награды"])
        self.more.click()
        self.assertTrue(page.evaluate("window.shown"))
        expect(page.locator("[data-cab-tab]:visible")).to_have_count(11)
        expect(page.locator('[data-cab-tab="rewards"]')).to_have_count(1)
        self.tab("players").click()
        self.more.click()
        page.evaluate("window.back()")
        expect(self.menu).to_be_hidden()
        expect(page.locator('[data-cab-panel="players"]')).to_be_visible()
        self.assertTrue(page.evaluate("window.shown"))
        page.evaluate("window.back()")
        expect(page.locator('[data-cab-panel="overview"]')).to_be_visible()
        self.assertFalse(page.evaluate("window.shown"))
        self.assertEqual(self.calls, ["login", "dashboard"])


if __name__ == "__main__":
    unittest.main()
