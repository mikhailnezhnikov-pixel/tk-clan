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
            p.evaluate("""() => hkDistrictCabinet.open(async route=>{
                if(route!=='/pit-capacity')throw Error('unused');
                const base={hk_at:1796650000,hk_version:'1.2.3',profile_match:true,linked:true};
                return {roster_at:1796650000,as_of:1796650001,fresh:1,entry_tokens_fresh:1,rows:[
                  {...base,nickname:'Игрок 1',usage:'today',linked:false},
                  {...base,nickname:'Игрок 2',usage:'today',fresh:true,entry_tokens:0,entry_tokens_fresh:true,entry_tokens_at:1796650000},
                  {...base,nickname:'Игрок 3',usage:'inactive'},
                  {nickname:'Игрок 4',usage:'unknown'},
                  {nickname:'Игрок 5',usage:'unseen',linked:true}
                ]};
            },true)""")
            p.wait_for_selector('#dc-hk-filter option',state='attached')
            p.locator('[data-dc-tab=limits]').click()
            table=p.locator('#dc-capacity-list')
            self.assertEqual(table.locator('tbody tr').count(),5)
            self.assertIn('2 / 5',p.locator('#dc-hk-summary').inner_text())
            self.assertTrue(table.evaluate('n=>n.scrollWidth<=n.clientWidth'))
            for key,number in [('gap',1),('unknown',4),('inactive',3),('unseen',5),('unlinked',1)]:
                p.select_option('#dc-hk-filter',key)
                self.assertEqual(table.locator('tbody tr').count(),1)
                self.assertIn('Игрок '+str(number),table.inner_text())
            p.select_option('#dc-hk-filter','today')
            p.fill('#dc-hk-search','игрок 2')
            self.assertEqual(table.locator('tbody tr').count(),1)
            self.assertEqual(table.locator('tbody td').nth(3).locator('b').inner_text(),'0')
            p.set_viewport_size({'width':1240,'height':820})
            self.assertTrue(table.evaluate('n=>n.scrollWidth<=n.clientWidth'))
            p.evaluate('hkDistrictCabinet.close()')
            self.assertEqual(p.locator('#dc-hk-search').input_value(),'')
            self.assertEqual(p.locator('#dc-hk-summary').inner_text(),'')
            self.assertEqual(table.inner_text(),'')
            b.close()
if __name__=="__main__":unittest.main()

class OverallDistrictBrowserTest(unittest.TestCase):
    def test_legacy_ranking_goes_to_public_view(self):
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
            self.assertEqual(p.locator('[data-dc-panel=ranking],#dc-past-list').count(),0)
            self.assertEqual(p.locator('#dc-public-ranks').get_attribute('href'),'../districts/')
            p.evaluate("hkDistrictCabinet.open(async () => {throw Error()})")
            p.wait_for_url('https://cabinet.test/districts/?view=overall')
            p.evaluate("""() => hkDistrictCabinet.open(async route=>{
                if(route!=='/pit-capacity')throw Error('unused');
                const base={hk_at:1796650000,hk_version:'1.2.3',profile_match:true,linked:true};
                return {roster_at:1796650000,as_of:1796650001,fresh:1,entry_tokens_fresh:1,rows:[
                  {...base,nickname:'Игрок 1',usage:'today',linked:false},
                  {...base,nickname:'Игрок 2',usage:'today',fresh:true,entry_tokens:0,entry_tokens_fresh:true,entry_tokens_at:1796650000},
                  {...base,nickname:'Игрок 3',usage:'inactive'},
                  {nickname:'Игрок 4',usage:'unknown'},
                  {nickname:'Игрок 5',usage:'unseen',linked:true}
                ]};
            },true)""")
            p.wait_for_selector('#dc-hk-filter option',state='attached')
            p.locator('[data-dc-tab=limits]').click()
            table=p.locator('#dc-capacity-list')
            self.assertEqual(table.locator('tbody tr').count(),5)
            self.assertIn('2 / 5',p.locator('#dc-hk-summary').inner_text())
            self.assertTrue(table.evaluate('n=>n.scrollWidth<=n.clientWidth'))
            for key,number in [('gap',1),('unknown',4),('inactive',3),('unseen',5),('unlinked',1)]:
                p.select_option('#dc-hk-filter',key)
                self.assertEqual(table.locator('tbody tr').count(),1)
                self.assertIn('Игрок '+str(number),table.inner_text())
            p.select_option('#dc-hk-filter','today')
            p.fill('#dc-hk-search','игрок 2')
            self.assertEqual(table.locator('tbody tr').count(),1)
            self.assertEqual(table.locator('tbody td').nth(3).locator('b').inner_text(),'0')
            p.set_viewport_size({'width':1240,'height':820})
            self.assertTrue(table.evaluate('n=>n.scrollWidth<=n.clientWidth'))
            p.evaluate('hkDistrictCabinet.close()')
            self.assertEqual(p.locator('#dc-hk-search').input_value(),'')
            self.assertEqual(p.locator('#dc-hk-summary').inner_text(),'')
            self.assertEqual(table.inner_text(),'')
            b.close()

    def test_previous_week_freezes_at_2115_yakutsk(self):
        with sync_playwright() as pw:
            b=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
            p=b.new_page()
            p.clock.install(time="2026-12-15T12:14:00Z")
            p.clock.pause_at("2026-12-15T12:14:45Z")
            p.route('https://cabinet.test/**',lambda r:r.fulfill(body='<title>TK</title>',content_type='text/html'))
            p.goto('https://cabinet.test/?section=team&week=previous')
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
                    generated_at:Math.floor(Date.now()/1000),top_king:{clan_id:'tk',districts:[{district_id:'a',city:'Бостон',name:'Гавань',rank:1,points:10}]},
                    districts:[{district_id:'a',city:'Бостон',name:'Гавань',final,captured_at:final?1797338371:1797335990,ranking:[]}],
                    aggregate:{total_districts:1,covered_districts:1,complete:final,final_districts:+final,ranking:[]}};
              });
            }""")
            cards=p.locator('#dc-tk-list')
            cards.locator('summary').click()
            self.assertEqual(p.locator('#dc-public-ranks').get_attribute('href'),'../districts/?week=previous')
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
            p.evaluate("""() => hkDistrictCabinet.open(async route=>{
                if(route!=='/pit-capacity')throw Error('unused');
                const base={hk_at:1796650000,hk_version:'1.2.3',profile_match:true,linked:true};
                return {roster_at:1796650000,as_of:1796650001,fresh:1,entry_tokens_fresh:1,rows:[
                  {...base,nickname:'Игрок 1',usage:'today',linked:false},
                  {...base,nickname:'Игрок 2',usage:'today',fresh:true,entry_tokens:0,entry_tokens_fresh:true,entry_tokens_at:1796650000},
                  {...base,nickname:'Игрок 3',usage:'inactive'},
                  {nickname:'Игрок 4',usage:'unknown'},
                  {nickname:'Игрок 5',usage:'unseen',linked:true}
                ]};
            },true)""")
            p.wait_for_selector('#dc-hk-filter option',state='attached')
            p.locator('[data-dc-tab=limits]').click()
            table=p.locator('#dc-capacity-list')
            self.assertEqual(table.locator('tbody tr').count(),5)
            self.assertIn('2 / 5',p.locator('#dc-hk-summary').inner_text())
            self.assertTrue(table.evaluate('n=>n.scrollWidth<=n.clientWidth'))
            for key,number in [('gap',1),('unknown',4),('inactive',3),('unseen',5),('unlinked',1)]:
                p.select_option('#dc-hk-filter',key)
                self.assertEqual(table.locator('tbody tr').count(),1)
                self.assertIn('Игрок '+str(number),table.inner_text())
            p.select_option('#dc-hk-filter','today')
            p.fill('#dc-hk-search','игрок 2')
            self.assertEqual(table.locator('tbody tr').count(),1)
            self.assertEqual(table.locator('tbody td').nth(3).locator('b').inner_text(),'0')
            p.set_viewport_size({'width':1240,'height':820})
            self.assertTrue(table.evaluate('n=>n.scrollWidth<=n.clientWidth'))
            p.evaluate('hkDistrictCabinet.close()')
            self.assertEqual(p.locator('#dc-hk-search').input_value(),'')
            self.assertEqual(p.locator('#dc-hk-summary').inner_text(),'')
            self.assertEqual(table.inner_text(),'')
            b.close()
