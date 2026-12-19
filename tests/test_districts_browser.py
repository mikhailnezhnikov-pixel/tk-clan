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
            rows=fixture.m.snapshot(db)['districts']
            for row in rows:
                row['extra']=row['ranking'][3:]
                row['ranking']=row['ranking'][:3]
                row['complete']=row['ranking_complete']
            def snapshot(districts):
                return dict(schema_version=1,districts=districts,archive=False,starts_at=t,ends_at=t+604800,
                    generated_at=t+120,aggregate=dict(ranking=[],stale_count=int(bool(districts)),complete=False,
                    covered_districts=len(districts),total_districts=len(districts)))
            with sync_playwright() as pw:
                browser=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
                page=browser.new_page(locale="ru-RU",viewport={"width":320,"height":780})
                page.clock.install()
                errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
                state={"fail":False,"empty":False}
                def intercept(route):
                    url=route.request.url
                    if url.endswith("/api/v1/public/district-standings?week=current"):
                        if state["fail"]:route.fulfill(status=503,body="unavailable",headers={"Access-Control-Allow-Origin":"*"})
                        else:route.fulfill(status=200,json=snapshot([] if state["empty"] else rows),headers={"Access-Control-Allow-Origin":"*"})
                    elif url.startswith("http://127.0.0.1:"):route.continue_()
                    else:route.abort()
                page.route("**/*",intercept)
                page.goto(self.url,wait_until="domcontentloaded")
                expect(page.locator('#status')).to_contain_text('Старше двух часов — 1')
                expect(page.locator('.district')).to_have_count(2)
                expect(page.locator('.district li')).to_have_count(6)
                page.locator('#five').check()
                expect(page.locator('.district li')).to_have_count(10)
                self.assertEqual(page.locator('.district li').filter(has_text='<img src=x onerror=alert(1)>').count(),1)
                self.assertEqual(page.locator('.district li img').count(),0)
                expect(page.locator('.district p.warning')).to_contain_text('последний полный')
                self.assertIn("Тестовый округ Б",page.locator(".district").first.inner_text())
                scores=page.locator(".district").filter(has_text="Тестовый округ А").locator("li b")
                self.assertEqual(scores.nth(0).inner_text(),"0")
                self.assertEqual(scores.nth(1).inner_text(),"—")
                self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"),320)
                page.locator("#district-city").select_option("Тестовый город Б")
                self.assertEqual(page.locator(".district").count(),1)
                page.locator("#district-city").select_option("")
                page.locator("#district-owner").select_option("unowned")
                self.assertEqual(page.locator(".district").count(),1)
                page.locator("#district-owner").select_option("")
                page.locator("#query").fill("Клан 2")
                self.assertEqual(page.locator(".district .matched").count(),2)
                page.locator("#query").fill("нет такого клана")
                self.assertEqual(page.locator(".district").count(),0)
                page.locator("#query").fill("")
                state["fail"]=True;page.locator("#district-refresh").click()
                expect(page.locator('#status')).to_contain_text('Обновление не удалось')
                self.assertEqual(page.locator(".district").count(),2)
                state["fail"]=False;state["empty"]=True # next automatic refresh, no manual click
                page.clock.fast_forward(3600000)
                expect(page.locator('#status')).to_contain_text('Показано 0')
                self.assertEqual(page.locator(".district").count(),0)
                self.assertFalse(errors,errors)
                browser.close()

if __name__=="__main__":unittest.main()
