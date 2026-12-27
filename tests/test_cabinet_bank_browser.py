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
        self.posts = []
        self.post_results = []
        self.bank = dict(ok=True, balance=9200, issued=0, as_of="2031-02-28",
                         refresh_in=30, entries=[FIRST], next=ISSUE)
        self.bank.update(can_manage=False, revision=0, opened_on=FIRST["date"], received=0)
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
                       "Access-Control-Allow-Headers": "content-type,authorization",
                       "Access-Control-Allow-Methods": "GET, POST, OPTIONS"}
            if req.method == "OPTIONS":
                return route.fulfill(status=204, headers=headers)
            if req.headers.get("authorization") != "Bearer fixture":
                self.errors.append("bad auth")
            if req.method == "POST" and url.path == API + "bank/entries":
                posted = req.post_data_json
                self.posts.append(posted)
                result = self.post_results.pop(0)
                if result == "disconnect":
                    return route.abort()
                status, data = result
                return route.fulfill(status=status, headers=headers, json=data)
            if req.method != "GET":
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
        expect(page.locator("#bank-add")).to_be_hidden()
        expect(page.locator("#bank-editor")).to_be_hidden()
        expect(page.locator("#bank-entries tr")).to_have_count(1)
        self.bank.update(as_of="2031-03-01", balance=7900, issued=1300, refresh_in=2678400,
                         entries=[ISSUE, FIRST], next=dict(ISSUE, date="2031-04-01", balance=6600))
        page.evaluate("window.rollover()")
        expect(page.locator("#bank-entries tr")).to_have_count(2)
        expect(page.locator("#bank-entries tr").first).to_contain_text("Развитие скрипта")
        expect(page.locator("#bank-entries .bank-byline")).to_have_text("По расписанию")
        expect(page.locator("#bank-entries .bank-author")).to_have_count(0)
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


    def editor(self):
        self.bank.update(can_manage=True)
        page = self.page
        page.goto(SITE + "/cabinet/?tab=bank")
        page.locator("#bank-add").click()
        expect(page.locator("#bank-day")).to_have_attribute("min", FIRST["date"])
        expect(page.locator("#bank-day")).to_have_value(self.bank["as_of"])
        expect(page.locator("#bank-day")).to_have_attribute("max", self.bank["as_of"])
        return page

    def test_manager_backdate_preview_and_retry(self):
        page = self.editor()
        day = "2031-02-16"
        reason = "Подарки <b>конкурс</b>"
        entry = dict(kind="expense", date=day, amount=-1250, reason=reason, balance=7950, author="Ветер")
        posted = dict(self.bank, entries=[entry, FIRST], issued=1250, revision=1,
                      balance=7950, next=dict(ISSUE, balance=6650), replayed=True)
        self.post_results = ["disconnect", (200, posted)]
        page.locator("#bank-amount").fill("1 250")
        expect(page.locator("#bank-preview")).to_have_text("10 450")
        page.locator('[value="expense"] + span').click()
        expect(page.locator("#bank-preview")).to_have_text("7 950")
        page.locator("#bank-day").fill(day)
        page.locator("#bank-reason").fill(reason)
        page.locator("#bank-save").click()
        expect(page.locator("#bank-form-message")).to_contain_text("не подтверждено")
        expect(page.locator("#bank-reason")).to_have_value(reason)
        page.locator("#bank-save").click()
        expect(page.locator("#bank-editor")).to_be_hidden()
        expect(page.locator("#bank-notice")).to_contain_text("уже учтена")
        expect(page.locator("#bank-entries tr")).to_have_count(2)
        expect(page.locator("#bank-entries .bank-reason")).to_have_text(reason)
        expect(page.locator("#bank-entries .bank-reason b")).to_have_count(0)
        expect(page.locator("#bank-entries .bank-author")).to_have_text("Ветер")
        expect(page.locator("#bank-issued")).to_have_text("1 250")
        expect(page.locator("#bank-projection")).to_have_text("6 650")
        self.assertEqual(len(self.posts), 2)
        self.assertEqual(*self.posts)
        tx = self.posts[0].copy()
        self.assertRegex(tx.pop("request_id"), "^[a-f0-9]{32}$")
        self.assertEqual(tx, dict(kind="expense", amount=1250, date=day, reason=reason, revision=0))
        self.assertEqual(self.errors, [])

    def test_invalid_input_cancel_and_revoked_permission(self):
        page = self.editor()
        page.locator("#bank-reason").fill("Ошибка")
        for value in ["-3", "0", "0.5", "1e3"]:
            page.locator("#bank-amount").fill(value)
            page.locator("#bank-save").click()
            expect(page.locator("#bank-form-message")).to_contain_text("целое")
        page.locator("#bank-amount").fill("100")
        page.locator("#bank-reason").fill("   ")
        page.locator("#bank-save").click()
        expect(page.locator("#bank-form-message")).to_contain_text("за что")
        page.locator("#bank-cancel").click()
        self.assertFalse(self.posts)
        page.locator("#bank-add").click()
        expect(page.locator("#bank-reason")).to_have_value("")
        self.bank["can_manage"] = False
        page.locator("#bank-reason").fill("Совместный фонд")
        page.locator("#bank-amount").fill("40")
        self.post_results = [(403, {"error":"bank_manager_required"})]
        page.locator("#bank-save").click()
        expect(page.locator("#bank-add")).to_be_hidden()
        expect(page.locator("#bank-editor")).to_be_hidden()
        expect(page.locator("#bank-notice")).to_contain_text("только управляющие")
        expect(page.locator("#bank-balance")).to_have_text("9 200")
        self.assertEqual(self.errors, [])

    def test_authors_visible_to_readers_and_bound_to_their_rows(self):
        page = self.page
        nick = "<strong>Север</strong> " + "🐹" * 24
        income = dict(kind="income", date="2031-02-26", amount=170, reason="Взнос", balance=9370, author="Обзор")
        expense = dict(kind="expense", date="2031-02-26", amount=-30, reason="Приз", balance=9340, author=nick)
        self.bank.update(revision=2, entries=[expense, income, FIRST], received=170, issued=30, balance=9340)
        page.goto(SITE + "/cabinet/?tab=bank")
        rows = page.locator("#bank-entries tr")
        expect(rows).to_have_count(3)
        expect(page.locator("#bank-add")).to_be_hidden()
        expect(rows.first.locator(".bank-author")).to_have_text(nick)
        expect(rows.first.locator("strong")).to_have_count(0)
        expect(rows.nth(1).locator(".bank-byline")).to_have_text("Автор записи · Обзор")
        expect(rows.last.locator(".bank-byline")).to_have_count(0)
        for width in [320, 390, 768, 1210]:
            page.set_viewport_size({"width":width, "height":920})
            self.assertTrue(page.evaluate("document.querySelector('#bank').scrollWidth<=document.querySelector('#bank').clientWidth+1"))
        page.evaluate("window.TopKingCabinetI18n.apply('en')")
        expect(rows.nth(1).locator(".bank-byline")).to_have_text("Recorded by · Обзор")
        page.evaluate("window.TopKingCabinetI18n.apply('fa')")
        expect(rows.first.locator(".bank-author")).to_have_text(nick)
        page.evaluate("window.TopKingCabinetI18n.apply('ru')")
        self.bank["entries"] = [dict(expense, author=""), income, FIRST]
        page.locator("#bank-refresh").click()
        expect(rows.first.locator(".bank-byline")).to_have_text("Автор неизвестен")
        self.status = 401
        page.locator("#bank-refresh").click()
        expect(page.locator("#bank-entries")).to_be_empty()
        self.assertEqual(self.errors, [])

    def test_conflict_requires_review_and_posted_reason_is_not_translated(self):
        page = self.editor()
        page.locator("#bank-reason").fill("Подарки")
        page.locator("#bank-amount").fill("100")
        other = dict(kind="income", date="2031-02-26", amount=35, reason="Банк", balance=9235)
        self.bank.update(revision=1, entries=[other,FIRST], balance=9235, received=35)
        self.post_results = [(409, {"error":"bank_changed"})]
        page.locator("#bank-save").click()
        expect(page.locator("#bank-form-message")).to_contain_text("История изменилась")
        expect(page.locator("#bank-entries tr")).to_have_count(2)
        expect(page.locator("#bank-amount")).to_have_value("100")
        expect(page.locator("#bank-preview")).to_have_text("9 335")
        self.assertEqual(len(self.posts), 1)
        new = dict(kind="income", date="2031-02-28", amount=100, reason="Подарки", balance=9335)
        self.bank.update(revision=2, entries=[new,other,FIRST], balance=9335, received=135)
        self.post_results = [(200, self.bank)]
        page.locator("#bank-save").click()
        expect(page.locator("#bank-notice")).to_contain_text("сохранена")
        expect(page.locator("#bank-received")).to_have_text("135")
        self.assertEqual([x["revision"] for x in self.posts], [0,1])
        page.evaluate("window.TopKingCabinetI18n.apply('en')")
        expect(page.locator("#bank-entries .bank-reason")).to_have_text(["Подарки","Банк"])
        self.assertEqual(self.errors, [])


if __name__ == "__main__":
    unittest.main()
