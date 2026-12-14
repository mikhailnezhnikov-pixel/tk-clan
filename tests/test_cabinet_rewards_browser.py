"""Cabinet reward queue regression with all network requests intercepted."""
import shutil
import unittest
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://tk-clan.ru"
API = "https://hk-api.tk-clan.ru/api/v1/cabinet"


class RewardQueueTest(unittest.TestCase):
    def test_queue_recovers_without_writing(self):
        calls, errors = [], []
        replies = ["disconnect", 200]
        queue = {
            "can_manage": True, "order_baseline": ["a", "b"], "preview": "test",
            "rows": [dict(id=i, name=i, score=n, status="waiting", score_source="statistics")
                     for i, n in [("a", 1), ("b", 20)]],
            "target": {"kind": "test", "thread_id": 1}, "targets": [],
        }

        def serve(route):
            req = route.request
            url = urlsplit(req.url)
            if req.url.startswith(SITE + "/"):
                path = ROOT / url.path.lstrip("/")
                if path.is_dir():
                    path = path / "index.html"
                if path.is_file() and path.suffix in [".js", ".css", ".html"]:
                    return route.fulfill(path=path)
            if req.url.startswith(API + "/"):
                headers = {"Access-Control-Allow-Origin": SITE,
                           "Access-Control-Allow-Headers": "content-type,authorization"}
                if req.method == "OPTIONS":
                    return route.fulfill(status=204, headers=headers)
                if req.url == API + "/dashboard":
                    return route.fulfill(json={"member": {}}, headers=headers)
                calls.append((req.method, req.url))
                reply = replies.pop(0) if replies else 500
                if reply == "disconnect":
                    return route.abort("connectionreset")
                return route.fulfill(status=reply, headers=headers, json=queue if reply == 200 else {})
            route.abort()

        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium") or None,
                                         headless=True, args=["--no-sandbox"])
            page = browser.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route("**/*", serve)
            page.add_init_script("localStorage.setItem('tk_clan_cabinet_session','test')")
            page.goto(SITE + "/cabinet/?tab=rewards")
            rows = page.locator("#rq-rows .rq-row")
            expect(rows).to_have_count(2)
            expect(rows.first).to_have_attribute("data-id", "a")
            self.assertEqual(len(calls), 2)
            for width in [320, 390, 768, 1080, 1280, 1440]:
                page.set_viewport_size({"width": width, "height": 800})
                self.assertTrue(page.locator(".cab-tab").evaluate_all(
                    "tabs=>tabs.every(t=>t.hidden || t.scrollWidth<=t.clientWidth+1)"), width)
            rows.first.locator("select").select_option("received")
            page.on("dialog", lambda dialog: dialog.accept())
            replies.extend([502, "disconnect"])
            refresh = page.locator("#rq-refresh")
            refresh.click()
            expect(refresh).to_have_text("Повторить загрузку")
            expect(rows.first.locator("select")).to_have_value("received")
            expect(page.locator("#rq-publish")).to_be_disabled()
            expect(page.locator("#rq-save")).to_be_enabled()
            replies.append(200)
            refresh.click()
            expect(refresh).to_have_text("Обновить")
            expect(rows.first).to_have_attribute("data-id", "a")
            replies.append(200)
            refresh.click()
            expect(rows.first).to_have_attribute("data-id", "b")
            replies.append(401)
            refresh.click()
            expect(page.locator("#rq-message")).to_contain_text("Сессия истекла")
            self.assertEqual(calls, [("GET", API + "/rewards")] * 7)
            self.assertFalse(errors, errors)
            browser.close()
