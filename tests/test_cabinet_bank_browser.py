"""Private bank UI, using synthetic amounts and intercepted connections only."""
import shutil
import unittest
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://tk-clan.ru"
API = "/api/v1/cabinet/"
FIRST = dict(date="2031-02-15", kind="opening", amount=9200, balance=9200)
ISSUE = dict(date="2031-03-01", kind="development", amount=-1300, balance=7900)


class BankBrowser(unittest.TestCase):
    def setUp(self):
        pw = sync_playwright().start()
        self.addCleanup(pw.stop)
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or None,
                                     headless=True, args=["--no-sandbox"])
        self.addCleanup(browser.close)
        self.page = browser.new_page(viewport={"width": 390, "height": 844}, timezone_id="America/New_York")
        self.page.set_default_timeout(5000)
        self.errors = []
        self.calls = []
        self.bank = dict(ok=True, balance=9200, issued=0, as_of="2031-02-28",
                         refresh_in=30, entries=[FIRST], next=ISSUE)
        self.status = self.dashboard = 200
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.route("**/*", self.serve)
        self.page.add_init_script("""{
            localStorage.setItem('tk_clan_cabinet_session','fixture');
            const timeout=window.setTimeout.bind(window), interval=window.setInterval.bind(window);
            window.setTimeout=(fn,ms,...a)=>{
                if(ms===30000) window.rollover=fn;
                return timeout(fn,ms,...a);
            };
            window.setInterval=(fn,ms,...a)=>{
                if(ms===60000&&String(fn).includes('/dashboard')) window.dashboardTick=fn;
                return interval(fn,ms,...a);
            };
        }""")

    def serve(self, route):
        req = route.request
        url = urlsplit(req.url)
        if url.hostname == "tk-clan.ru":
            file = (ROOT / url.path.lstrip("/")).resolve()
            if file.is_dir():
                file /= "index.html"
            if ROOT in file.parents and file.is_file() and file.suffix in (".html", ".js", ".css"):
                return route.fulfill(path=file)
        if url.hostname == "hk-api.tk-clan.ru" and url.path.startswith(API):
            headers = {"Access-Control-Allow-Origin": SITE,
                       "Access-Control-Allow-Headers": "content-type,authorization"}
            if req.method == "OPTIONS":
                return route.fulfill(status=204, headers=headers)
            if req.headers.get("authorization") != "Bearer fixture" or req.method != "GET":
                self.errors.append("bad request")
            if url.path == API + "dashboard":
                return route.fulfill(status=self.dashboard, headers=headers, json={"member": {"first_name": "Test"}})
            if url.path == API + "bank":
                self.calls.append(req.method)
                return route.fulfill(status=self.status, headers=headers, json=self.bank if self.status == 200 else {})
        return route.abort()

    def test_calendar_reopen_and_revocation(self):
        page = self.page
        page.goto(SITE + "/cabinet/")
        tab = page.locator('[data-cab-tab="bank"]')
        expect(tab).to_be_visible()
        self.assertFalse(self.calls)
        tab.click()
        expect(page.locator("#bank-balance")).to_have_text("9 200")
        self.assertIn("tab=bank", page.url)
        expect(page.locator("#bank-entries tr")).to_have_count(1)
        self.bank.update(as_of="2031-03-01", balance=7900, issued=1300, refresh_in=2678400,
                         entries=[ISSUE, FIRST], next=dict(ISSUE, date="2031-04-01", balance=6600))
        page.evaluate("window.rollover()")
        expect(page.locator("#bank-entries tr")).to_have_count(2)
        expect(page.locator("#bank-entries tr").first).to_contain_text("Развитие скрипта")
        expect(page.locator("#bank-balance")).to_have_text("7 900")
        expect(page.locator("#bank-next-date")).to_have_text("01.04.2031")
        expect(page.locator("#bank-projection")).to_have_text("6 600")
        page.locator('[data-cab-tab="overview"]').first.click()
        expect(page.locator("#bank-balance")).to_be_empty()
        expect(page.locator("#bank-entries")).to_be_empty()
        tab.click()
        expect(page.locator("#bank-entries tr")).to_have_count(2)
        page.reload()
        expect(page.locator("#bank-entries tr")).to_have_count(2)
        self.assertEqual(self.calls, ["GET"] * 4)
        self.assertNotIn("7900", page.evaluate("JSON.stringify(localStorage)"))
        self.dashboard = 401
        page.evaluate("window.dashboardTick()")
        expect(page.locator("#login")).to_be_visible()
        expect(page.locator("#bank-content")).to_be_hidden()
        expect(page.locator("#bank-balance")).to_be_empty()
        expect(page.locator("#bank-entries")).to_be_empty()
        self.assertEqual(self.errors, [])

    def test_error_retry_and_responsive_layout(self):
        page = self.page
        self.status = 502
        page.goto(SITE + "/cabinet/?tab=bank")
        expect(page.locator("#bank-state")).to_contain_text("Не удалось")
        expect(page.locator("#bank-content")).to_be_hidden()
        self.status = 200
        page.locator("#bank-refresh").click()
        expect(page.locator("#bank-content")).to_be_visible()
        for width in [320, 390, 520, 768, 1210, 1440]:
            page.set_viewport_size({"width":width, "height":850})
            self.assertTrue(page.evaluate("""[...document.querySelectorAll(
                '#bank,#bank table,.cab-tab-group,.cab-tab')].every(e=>e.hidden||e.scrollWidth<=e.clientWidth+1)"""), width)
        self.status = 403
        page.locator("#bank-refresh").click()
        expect(page.locator("#bank-state")).to_contain_text("войдите")
        expect(page.locator("#bank-entries")).to_be_empty()
        expect(page.locator("#bank-balance")).to_be_empty()
        self.assertEqual(self.errors, [])


if __name__ == "__main__":
    unittest.main()
