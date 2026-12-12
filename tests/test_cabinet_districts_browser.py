import shutil,unittest,re
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class CabinetDistrictBrowserTest(unittest.TestCase):
    def test_expand_income_and_aggregate(self):
        with sync_playwright() as pw:
            b=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
            p=b.new_page(viewport={"width":320,"height":760})
            html=(ROOT/"cabinet/index.html").read_text()
            start=html.index('<section class="cab-panel" data-cab-panel="districts"')
            end=html.index('<section class="cab-panel" data-cab-panel="site-stats"',start)
            markup=html[start:end].replace('data-cab-panel="districts" hidden','data-cab-panel="districts"')
            p.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}</style>'+markup)
            p.add_style_tag(path=str(ROOT/"cabinet/districts.css"))
            p.add_script_tag(path=str(ROOT/"cabinet/districts.js"))
            p.evaluate("""() => {
              window.calls=0;
              const rows=Array.from({length:5},(_,i)=>({rank:i+1,name:'Клан '+(i+1),points:4057075-i}));
              window.fixture={schema_version:1,districts:[
                {district_id:'a',city:'Берлин',name:'Улицы без вывесок',income:[{currency_id:'cur_alliance',quantity:625}],owner_status:'unowned',ranking:rows},
                {district_id:'b',city:'Москва',name:'Тихие дворы',income:null,owner_status:'unknown',ranking:rows}],
                aggregate:{covered_districts:1,total_districts:2,returned_rows:8,complete:false,ranking:[{rank:1,name:'Клан A',points:10000000,regions:2}]},
                top_king:{owned:0,ranked:1,members_covered:1,districts:[{district_id:'a',city:'Берлин',name:'Улицы без вывесок',owner_status:'unowned',owned:false,rank:6,points:500,players:[{rank:1,name:'Игрок A',points:500}]}]}};
              window.hkDistrictCabinet.open(async path=>{calls++;if(path!=='/district-rankings')throw Error();return fixture});
            }""")
            p.wait_for_function("document.querySelectorAll('#dc-list .dc-region').length===2")
            p.locator("[data-dc-tab=regions]").click()
            self.assertIn("625/час",p.locator("#dc-list .dc-region").first.inner_text())
            self.assertIn("Доход —",p.locator("#dc-list .dc-region").nth(1).inner_text())
            p.locator("#dc-list .dc-region summary").first.click()
            self.assertEqual(p.locator("#dc-list .dc-region").first.locator("tbody tr").count(),5)
            self.assertIn("4\u00a0057\u00a0075",p.locator("#dc-list .dc-region").first.inner_text())
            p.locator('[data-dc-tab=team]').click()
            self.assertIn('6 место',p.locator('#dc-tk-list').inner_text())
            p.locator('#dc-tk-list summary').click()
            self.assertIn('Игрок A',p.locator('#dc-tk-list').inner_text())
            self.assertIn('захваченных округов пока нет',p.locator('#dc-tk-note').inner_text())
            p.locator("[data-dc-tab=ranking]").click()
            self.assertIn("1 из 2",p.locator("#dc-coverage").inner_text())
            self.assertIn("10\u00a0000\u00a0000",p.locator("#dc-aggregate-list").inner_text())
            p.locator("[data-dc-tab=regions]").click()
            p.locator("#dc-city").select_option("Москва")
            self.assertEqual(p.locator("#dc-list .dc-region").count(),1)
            p.locator("#dc-city").select_option("")
            self.assertTrue(p.locator("#dc-list .dc-region").first.evaluate("e=>e.open"))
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
