import shutil,unittest
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class CabinetDistrictBrowserTest(unittest.TestCase):
    def test_team_results_and_private_capacity(self):
        with sync_playwright() as pw:
            b=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
            p=b.new_page(viewport={"width":320,"height":760})
            html=(ROOT/"cabinet/index.html").read_text()
            start=html.index('<section class="cab-panel" data-cab-panel="districts"')
            end=html.index('<section class="cab-panel" data-cab-panel="site-stats"',start)
            markup=html[start:end].replace('data-cab-panel="districts" hidden','data-cab-panel="districts"')
            p.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}</style>'+markup)
            p.add_style_tag(path=str(ROOT/"cabinet/districts.css"))
            p.add_script_tag(path=str(ROOT/"assets/district-freshness.js"))
            p.add_script_tag(path=str(ROOT/"cabinet/districts.js"))
            p.evaluate("""() => {
              const berlin={captured_at:Math.floor(Date.now()/1000)-7300,district_id:'a',city:'Берлин',name:'Улицы без вывесок',income:[{currency_id:'cur_alliance',quantity:625}],
                owner_status:'unowned',owned:false,rank:6,points:500,players:[{rank:1,name:'Игрок A',points:500}]};
              const fixture={schema_version:1,districts:[berlin],top_king:{owned:0,ranked:1,members_covered:1,districts:[berlin]}};
              hkDistrictCabinet.open(async path=>{if(path!=='/district-rankings')throw Error();return fixture});
            }""")
            p.wait_for_function("document.querySelectorAll('#dc-tk-list details').length===1")
            self.assertIn('Снимков старше 2 ч — 1',p.locator('#dc-message').inner_text())
            self.assertIn('Якутск',p.locator('#dc-message').inner_text())
            p.locator('[data-dc-tab=team]').click()
            self.assertIn('6 место',p.locator('#dc-tk-list').inner_text())
            p.locator('#dc-tk-list summary').click()
            self.assertIn('Игрок A',p.locator('#dc-tk-list').inner_text())
            self.assertIn('захваченных округов пока нет',p.locator('#dc-tk-note').inner_text())
            self.assertIn('625/час',p.locator('#dc-tk-list').inner_text())
            self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"),320)
            self.assertTrue(p.locator('#dc-capacity').is_hidden())
            p.evaluate("""() => hkDistrictCabinet.open(async route => {
              if(route!=='/pit-capacity')throw Error('district request failed');
              return {
                rows:[
                  {nickname:'Игрок A',rows:[[0,48,150],[null,44,140],[3,36,138]],observed_at:1796650000,fresh:true,
                   entry_tokens:0,entry_tokens_at:1796650000,entry_tokens_fresh:true,baseline:{name:'Игрок A',values:[60,50,110]}},
                  {nickname:'Нет отчёта',rows:null,observed_at:null},
                  {nickname:'Есть запас',rows:null,observed_at:null,entry_tokens:1200,entry_tokens_at:1796550000,entry_tokens_fresh:false}
                ],
                received:1,eligible:3,fresh:1,members_total:4,baseline_count:2,baseline_matched:1,
                entry_tokens_fresh:1,baseline_unmatched:[{name:'Старый игрок',values:[20,30,40]}]
              };
            },true)""")
            p.wait_for_function("document.querySelector('#dc-capacity-list table')!==null")
            p.locator("[data-dc-tab=limits]").click()
            self.assertIn('Жетоны входа',p.locator('#dc-capacity-list thead').inner_text())
            stocks=p.locator('#dc-capacity-list .dc-entry-stock')
            self.assertEqual(stocks.nth(0).locator('b').inner_text(),'0')
            self.assertEqual(stocks.nth(1).locator('b').inner_text(),'1\u00a0200')
            self.assertIn('устарело',stocks.nth(1).inner_text())
            self.assertEqual(stocks.nth(2).locator('b').inner_text(),'—')
            self.assertIn('свежие запасы жетонов 1 / 3',p.locator('#dc-capacity-status').inner_text())
            self.assertIn('0 / 48',p.locator('#dc-capacity-list').inner_text())
            self.assertIn('— / 44',p.locator('#dc-capacity-list').inner_text())
            self.assertIn('MAX 150',p.locator('#dc-capacity-list').inner_text())
            self.assertIn('60 / 50 / 110',p.locator('#dc-capacity-list').inner_text())
            self.assertIn('20 / 30 / 40',p.locator('#dc-capacity-list').inner_text())
            self.assertIn('Старый игрок',p.locator('#dc-capacity-list').inner_text())
            self.assertIn('не сопоставлен',p.locator('#dc-capacity-list').inner_text())
            self.assertIn('сопоставлено 1',p.locator('#dc-capacity-status').inner_text())
            self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"),320)
            p.evaluate("hkDistrictCabinet.close()")
            self.assertTrue(p.locator("#dc-capacity").is_hidden())
            self.assertEqual(p.locator("#dc-capacity-list").inner_text(),"")
            b.close()
if __name__=="__main__":unittest.main()

class OverallDistrictBrowserTest(unittest.TestCase):
    def test_aggregate_and_search(self):
        with sync_playwright() as pw:
            b=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
            p=b.new_page(viewport={"width":320,"height":760})
            p.set_default_timeout(4500)
            p.route('https://cabinet.test/**',lambda r:r.fulfill(body='<title>TK</title>',content_type='text/html'))
            p.goto('https://cabinet.test/?tab=districts&section=ranking')
            html=(ROOT/"cabinet/index.html").read_text()
            start=html.index('<section class="cab-panel" data-cab-panel="districts"')
            end=html.index('<section class="cab-panel" data-cab-panel="site-stats"',start)
            p.set_content('<style>body{margin:0}*{box-sizing:border-box}</style>'+html[start:end].replace('data-cab-panel="districts" hidden','data-cab-panel="districts"'))
            p.add_style_tag(path=str(ROOT/"cabinet/districts.css"))
            p.add_script_tag(path=str(ROOT/"assets/district-freshness.js"))
            p.add_script_tag(path=str(ROOT/"cabinet/districts.js"))
            p.evaluate("""() => {
              window.fixture={schema_version:1,districts:[],top_king:{clan_id:'tk',districts:[]},
                aggregate:{covered_districts:29,total_districts:30,complete:false,ranking:[
                 {rank:1,clan_id:'rival',name:'<b>Other</b>',regions:5,points:'9007199254740993'},
                 {rank:2,clan_id:'tk',name:'Top King',regions:2,points:53905390}]}};
              hkDistrictCabinet.open(async path=>{
                if(path==='/district-rankings')return structuredClone(fixture);
                if(path!=='/district-rankings?week=previous')throw Error();
                const d=structuredClone(fixture);
                d.archive=true;d.starts_at=1796731200;d.ends_at=1797336000;
                d.districts=[{city:'Москва',name:'Округ',captured_at:1797335990,ranking:[
                  {rank:1,name:'Один',points:5050505},{rank:2,name:'Два',points:5050504}]}];
                d.aggregate.ranking[1].points=123;
                return d;
              });
            }""")
            p.locator('.dc-overall .dc-ours').wait_for()
            self.assertIn('29 из 30',p.locator('#dc-overall-coverage').inner_text())
            self.assertIn('53 905 390',p.locator('#dc-overall-tk').inner_text().replace(chr(160),' '))
            self.assertIn('9 007 199 254 740 993',p.locator('.dc-overall').inner_text().replace(chr(160),' '))
            self.assertEqual(p.locator('.dc-overall b').count(),0)
            self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"),320)
            p.locator('#dc-overall-search').fill('KING')
            self.assertEqual(p.locator('.dc-overall tbody tr').count(),1)
            self.assertEqual(p.locator('.dc-overall tbody .rank').inner_text(),'2')
            p.evaluate("fixture.aggregate.ranking[1].points=54600000")
            p.locator('#dc-refresh').click()
            self.assertIn('54 600 000',p.locator('#dc-overall-tk').inner_text().replace(chr(160),' '))
            p.locator('[data-dc-tab=team]').click()
            p.locator('[data-dc-tab=ranking]').click()
            self.assertIn('section=ranking',p.url)
            p.locator('[data-dc-week=previous]').click()
            self.assertIn('123 очков',p.locator('#dc-overall-tk').inner_text())
            self.assertIn('week=previous',p.url)
            p.locator('[data-dc-tab=strategy]').click()
            self.assertIn('Разрыв 1–2 · 1',p.locator('#dc-past-list').inner_text())
            p.locator('[data-dc-tab=ranking]').click()
            p.locator('[data-dc-week=current]').click()
            self.assertIn('54 600 000',p.locator('#dc-overall-tk').inner_text().replace(chr(160),' '))
            self.assertNotIn('week=previous',p.url)
            self.assertEqual(p.locator('#dc-past-list article').count(),0)
            p.evaluate("hkDistrictCabinet.close()")
            self.assertEqual(p.locator('#dc-overall-list').text_content(),'')
            b.close()

    def test_previous_week_freezes_at_2115_yakutsk(self):
        with sync_playwright() as pw:
            b=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
            p=b.new_page()
            p.clock.install(time="2026-12-15T12:14:00Z")
            p.clock.pause_at("2026-12-15T12:14:45Z")
            p.route('https://cabinet.test/**',lambda r:r.fulfill(body='<title>TK</title>',content_type='text/html'))
            p.goto('https://cabinet.test/?section=strategy&week=previous')
            html=(ROOT/"cabinet/index.html").read_text()
            start=html.index('<section class="cab-panel" data-cab-panel="districts"')
            end=html.index('<section class="cab-panel" data-cab-panel="site-stats"',start)
            p.set_content(html[start:end].replace('data-cab-panel="districts" hidden','data-cab-panel="districts"'))
            p.add_script_tag(path=str(ROOT/"cabinet/districts.js"))
            p.evaluate("""() => {
              window.reads=0;
              hkDistrictCabinet.open(async path=>{
                if(path!=='/district-rankings?week=previous')throw Error();
                reads++;
                const final=reads>=3;
                return {archive:true,schema_version:1,starts_at:1796731200,ends_at:1797336000,
                    generated_at:Math.floor(Date.now()/1000),top_king:{clan_id:'tk',districts:[]},
                    districts:[{city:'Бостон',name:'Гавань',final,captured_at:final?1797338371:1797335990,ranking:[]}],
                    aggregate:{total_districts:1,covered_districts:1,complete:final,final_districts:+final,ranking:[]}};
              });
            }""")
            cards=p.locator('#dc-past-list')
            self.assertIn('Замер до сброса',cards.inner_text())
            self.assertEqual(p.evaluate("reads"),1)
            p.clock.fast_forward(15000)
            self.assertEqual(p.evaluate("reads"),2)
            p.clock.fast_forward(3600000)
            p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            self.assertEqual(p.evaluate("reads"),2)
            p.evaluate("document.querySelector('#dc-refresh').click()")
            self.assertEqual(p.evaluate("reads"),3)
            self.assertIn('Итог из игры',cards.inner_text())
            self.assertNotIn('21:39',cards.inner_text())
            self.assertIn('21:39',cards.get_by_text('Итог из игры').get_attribute('title'))
            p.clock.fast_forward(3600000)
            self.assertEqual(p.evaluate("reads"),3)
            p.clock.fast_forward(7*86400000)
            self.assertEqual(p.evaluate("reads"),4)
            b.close()
