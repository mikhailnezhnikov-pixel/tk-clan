"""Browser smoke test for district dashboard using backend-generated fixtures."""
import functools
import http.server
import importlib.util
import tempfile
import shutil
import threading
import time
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("district_fixture",ROOT/"tests/test_district_rankings.py")
fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

class DistrictBrowserTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(QuietHandler,directory=str(ROOT)))
        cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True);cls.thread.start()
        cls.url=f"http://127.0.0.1:{cls.server.server_port}/districts/"
    @classmethod
    def tearDownClass(cls):cls.server.shutdown();cls.server.server_close()
    def test_filters_render_and_failed_refresh(self):
        with tempfile.TemporaryDirectory() as tmp:
            db=Path(tmp)/"fixture.sqlite"
            t=int(time.time())-120
            a=fixture.fixture(t,district="test-a")
            a["city"]="Тестовый город А";a["name"]="Тестовый округ А"
            a["ranking"][0]["name"]="<img src=x onerror=alert(1)>"
            a["ranking"][0]["points"]=0
            a["ranking"][1]["points"]=None
            b=fixture.fixture(t-7200,district="test-b")
            b["city"]="Тестовый город Б";b["name"]="Тестовый округ Б";b["owner_status"]="owned";b["owner"]={"clan_id":"test-owner","name":"Тестовый владелец"}
            fixture.m.ingest(db,a);fixture.m.ingest(db,b)
            newer={**a,"captured_at":t+60,"ranking_complete":False,"ranking":[]}
            fixture.m.ingest(db,newer)
            payload=fixture.m.snapshot(db)
            with sync_playwright() as pw:
                browser=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
                page=browser.new_page(viewport={"width":320,"height":780})
                page.clock.install()
                errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
                state={"fail":False,"empty":False}
                def intercept(route):
                    url=route.request.url
                    if url.endswith("/api/v1/public/district-rankings"):
                        if state["fail"]:route.fulfill(status=503,body="unavailable",headers={"Access-Control-Allow-Origin":"*"})
                        else:route.fulfill(status=200,json=({"schema_version":1,"districts":[]} if state["empty"] else payload),headers={"Access-Control-Allow-Origin":"*"})
                    elif url.startswith("http://127.0.0.1:"):route.continue_()
                    else:route.abort()
                page.route("**/*",intercept)
                page.goto(self.url,wait_until="domcontentloaded")
                page.wait_for_function("document.querySelector('#district-total').textContent==='2'")
                expect(page.locator("#district-status")).to_contain_text("Снимков старше 2 ч — 1")
                self.assertEqual(page.locator(".district-card").count(),2)
                self.assertEqual(page.locator(".district-card tbody tr").count(),10)
                self.assertEqual(page.locator(".district-card .clan").filter(has_text="<img src=x onerror=alert(1)>").count(),1)
                self.assertEqual(page.locator(".district-card .clan img").count(),0)
                self.assertIn("неполный",page.locator(".district-stale").first.inner_text())
                self.assertIn("Тестовый округ Б",page.locator(".district-card").first.inner_text())
                scores=page.locator(".district-card").filter(has_text="Тестовый округ А").locator(".score")
                self.assertEqual(scores.nth(1).inner_text(),"0")
                self.assertEqual(scores.nth(2).inner_text(),"—")
                self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"),320)
                page.locator("#district-city").select_option("Тестовый город Б")
                self.assertEqual(page.locator(".district-card").count(),1)
                page.locator("#district-city").select_option("")
                page.locator("#district-owner").select_option("unowned")
                self.assertEqual(page.locator(".district-card").count(),1)
                page.locator("#district-owner").select_option("")
                page.locator("#district-clan").fill("Клан 2")
                self.assertEqual(page.locator(".district-card .matched").count(),2)
                page.locator("#district-clan").fill("нет такого клана")
                self.assertEqual(page.locator(".district-card").count(),0)
                page.locator("#district-clan").fill("")
                state["fail"]=True;page.locator("#district-refresh").click()
                page.wait_for_function("document.querySelector('#district-status').dataset.state==='error'")
                self.assertEqual(page.locator(".district-card").count(),2)
                state["fail"]=False;state["empty"]=True # next automatic refresh, no manual click
                page.clock.fast_forward(3600000)
                page.wait_for_function("document.querySelector('#district-total').textContent==='0'")
                self.assertEqual(page.locator(".district-card").count(),0)
                self.assertFalse(errors,errors)
                browser.close()

if __name__=="__main__":unittest.main()
