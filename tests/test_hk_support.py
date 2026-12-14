"""Support reminders are local acknowledgments, independent for each player."""
import shutil
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "baseline/topking/HamsterKingMobile.current.user.js"


class SupportTest(unittest.TestCase):
    def test_reminder_and_account_changes(self):
        src = SCRIPT.read_text()
        support = src[src.index("function hkSupportTimer("):src.index("function renderUI(){",src.index("function hkSupportTimer("))]
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium") or None,
                                         headless=True, args=["--no-sandbox"])
            page = browser.new_page()
            page.route("**/*", lambda route: route.fulfill(content_type="text/html",
                       body='<div id="hk-panel"><button id="hk-donation">Support</button></div>'))
            page.goto("https://test.invalid/")
            page.add_script_tag(content="""
                const runtime={}, tr=k=>k, licenseRequestPlayerId=p=>p?.id||'';
                const playerDocument={player:null};
                let now=1000000000000;
                Date.now=()=>now;
                const change=(id,nickname)=>{playerDocument.player={id,nickname};runtime.refreshSupport(true)};
                const advance=ms=>{now+=ms;runtime.refreshSupport()};
                Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}}});
            """ + support)
            page.evaluate("hkSetupDonation(document.querySelector('#hk-panel'),'0'.repeat(16))")
            button = page.locator("#hk-donation")
            box = page.locator("#hk-donation-card")
            badge = page.locator("#hk-support-reminder")
            page.evaluate("change('a','First')")
            expect(button).to_be_visible()
            page.evaluate("advance(30*86400000-1)")
            expect(badge).to_be_hidden()
            page.evaluate("advance(1)")
            expect(badge).to_be_visible()
            page.click("#hk-donation")
            copy = page.locator('[data-i18n=donationCopy]')
            paid = page.locator("#hk-support-paid")
            confirm = page.locator('[data-i18n=donationConfirm]')
            field = page.locator("#hk-support-player")
            copy.click()
            paid.click()
            expect(confirm).to_be_disabled()
            field.select_option(label="First")
            expect(badge).to_be_visible()
            page.evaluate("change('b','Second')")
            expect(badge).to_be_hidden()
            expect(confirm).to_be_hidden()
            page.evaluate("advance(30*86400000)")
            expect(badge).to_be_visible()
            expect(box).to_be_hidden()
            button.click()
            copy.click()
            paid.click()
            field.select_option(label="Second")
            confirm.click()
            expect(badge).to_be_hidden()
            expect(button).to_be_hidden()
            expect(box).to_be_hidden()
            expect(page.locator("#hk-donation-number")).to_have_value("")
            page.evaluate("change('a','Renamed')")
            expect(badge).to_be_visible()
            page.evaluate("change('b','Second')")
            expect(badge).to_be_hidden()
            expect(button).to_be_hidden()
            page.evaluate("advance(30*86400000-1)")
            expect(button).to_be_hidden()
            page.evaluate("advance(1)")
            expect(button).to_be_visible()
            expect(badge).to_be_visible()
            self.assertTrue(button.evaluate("b=>b.classList.contains('hk-support-overdue')"))
            # A first-time marker alone is not evidence that a player confirmed.
            page.evaluate("localStorage.setItem('hk.support.reminder.v1.old',String(now-86400000));change('old','Old')")
            expect(button).to_be_visible()
            expect(badge).to_be_hidden()
            browser.close()
