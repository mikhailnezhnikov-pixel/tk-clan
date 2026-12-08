import shutil,unittest
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class WeekPlanBrowserTest(unittest.TestCase):
 def test_plan_filter_days_and_private_cleanup(self):
  html=(ROOT/'cabinet/index.html').read_text();start=html.index('<section class="cab-panel" data-cab-panel="districts"');end=html.index('<section class="cab-panel" data-cab-panel="site-stats"',start);markup=html[start:end].replace('data-cab-panel="districts" hidden','data-cab-panel="districts"')
  with sync_playwright() as pw:
   b=pw.chromium.launch(headless=True,executable_path=shutil.which('chromium') or None,args=['--no-sandbox'])
   for width in (320,390):
    p=b.new_page(viewport={'width':width,'height':760});p.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}</style>'+markup);p.add_style_tag(path=str(ROOT/'cabinet/districts.css'));p.add_script_tag(path=str(ROOT/'cabinet/districts.js'))
    p.evaluate('''() => {const days=Array.from({length:7},(_,i)=>({passes:[i+1,3,0],nodes:[i+1],extra:i===1?[0,7,0]:[0,0,0]}));let data={schema_version:1,starts_at:Math.floor(Date.now()/1000)-100,ends_at:Math.floor(Date.now()/1000)+604700,provisional:true,total_members:3,pending:['Ожидаем A'],groups:[{title:'Москва — Тихие дворы',players:[{name:'Игрок A',nickname:'A',days,score:1000,pool_score:2000}]},{title:'Москва — Гаражный кооператив',players:[{name:'Игрок B',nickname:'B',days,score:3000,pool_score:4000}]}]};hkDistrictCabinet.open(async path=>{if(path==='/district-plan')return {plan:data};throw Error('ranking offline')},false)}''')
    p.wait_for_function("document.querySelectorAll('#dc-plan-rows tbody tr').length===2");self.assertIn('2/3',p.locator('#dc-plan-status').inner_text());self.assertIn('Ожидаем A',p.locator('#dc-plan-pending').inner_text());p.locator('#dc-plan-day').select_option('2');self.assertEqual(p.locator('#dc-plan-rows .dc-plan-deficit').count(),2);self.assertIn('0 / 7 / 0',p.locator('#dc-plan-rows').inner_text());p.locator('#dc-plan-search').fill('Игрок B');self.assertEqual(p.locator('#dc-plan-rows tbody tr').count(),1);p.locator('#dc-plan-day').select_option('0');self.assertIn('28',p.locator('#dc-plan-rows tbody tr').inner_text());self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'),width);p.evaluate('hkDistrictCabinet.close()');self.assertTrue(p.locator('#dc-plan').is_hidden());self.assertEqual(p.locator('#dc-plan-rows').inner_text(),'');p.close()
   b.close()
if __name__=='__main__':unittest.main()
