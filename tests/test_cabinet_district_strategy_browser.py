import shutil
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class DistrictStrategyBrowserTest(unittest.TestCase):
    def test_podium_branch_capacity_switching_and_permissions(self):
        html = (ROOT / 'cabinet/index.html').read_text()
        start = html.index('<section class="cab-panel" data-cab-panel="districts"')
        end = html.index('<section class="cab-panel" data-cab-panel="site-stats"', start)
        markup = html[start:end].replace('data-cab-panel="districts" hidden', 'data-cab-panel="districts"')
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True, executable_path=shutil.which('chromium') or None, args=['--no-sandbox'])
            for width in (320, 1000):
                with self.subTest(width=width):
                    page = browser.new_page(viewport={'width': width, 'height': 820})
                    page.set_default_timeout(6000)
                    page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}</style>' + markup)
                    page.add_style_tag(path=str(ROOT / 'cabinet/districts.css'))
                    page.add_script_tag(path=str(ROOT / 'cabinet/district-strategy.js'))
                    page.add_script_tag(path=str(ROOT / 'cabinet/districts.js'))
                    page.evaluate("""() => {
                      const now = Date.parse('2026-12-12T09:00:00Z') / 1000;
                      Date.now = () => now * 1000;
                      const ends_at = now + 270000;
                      const node = (id,kind,entries) => ({id,kind,entries,start_round:1,rounds:1});
                      const graph = {operation:'op',captured_at:now,ends_at,nodes:[node(1,0,5),node(2,1,8),node(3,2,3)],routes:[[1,3],[1,2]]};
                      const r = (rank,name,points,ours=false) => ({rank,name,points,ours});
                      const a = {id:'a',city:'Москва',name:'Тихие дворы',income:[{currency_id:'cur_alliance',quantity:625}],
                        top:[r(1,'Соперник',24000),r(2,'ТК',6000,true),r(3,'Третий',2000)],
                        gap:18001,ours:6000,ranking_at:now,fresh:true,ends_at,graph};
                      const b = {...a,id:'b',city:'Токио',name:'Кошачий неон',gap:101};
                      const c = {...a,id:'c',city:'Окленд',name:'Без снимка',fresh:false,gap:null,graph:null,top:[]};
                      const player = (name,rows,extra={}) => ({name,rows,standings:[],slot_known:true,...extra});
                      window.model = {schema_version:1, generated_at:now,can_plan:true,benchmark:{rate:1000,high:1300,samples:5},
                        districts:[a,b,c],players:[
                          player('Борис',[[6,6,150],[8,8,150],[0,0,150]]),
                          player('Ирина',[[6,6,150],[3,8,150],[3,3,150]],{slot:'b',standings:[{district:'b',points:2000}]}),
                          player('Свой игрок',[[10,10,150],[10,10,150],[10,10,150]],{slot:'a'}),
                          player('Нет уровня',[[10,10,null],[10,10,150],[10,10,150]])
                        ]};
                      window.openStrategyFixture = manage => hkDistrictCabinet.open(async route => {
                        if(route==='/district-strategy')return {...model,can_plan:manage,players:manage?model.players:[],benchmark:manage?model.benchmark:null};
                        throw Error('other endpoint mocked');
                      }, manage);
                      openStrategyFixture(true);
                    }""")
                    page.locator('[data-dc-tab=strategy]').click()
                    page.wait_for_function("document.querySelectorAll('#dc-strategy-list article').length === 3")
                    page.locator('#dc-strategy-settings summary').click()
                    self.assertTrue(page.locator('#dc-strategy-reset').is_checked())
                    page.locator('#dc-strategy-reset').uncheck()
                    card = page.locator('#dc-strategy-list article').filter(has_text='Тихие дворы')
                    self.assertEqual(card.locator('.dc-strategy-podium li').count(), 3)
                    self.assertIn('18\u00a0001', card.inner_text())
                    self.assertIn('2 чел.', card.inner_text())
                    card.get_by_role('button', name='Ветки и состав').click()
                    team = card.locator('.dc-strategy-team')
                    self.assertIn('Борис', team.inner_text())
                    self.assertIn('Ирина', team.inner_text())
                    self.assertIn('под риском сброса', team.inner_text())
                    self.assertNotIn('Свой игрок', team.inner_text())
                    self.assertNotIn('Нет уровня', team.inner_text())
                    self.assertIn('1 → 2', team.inner_text())
                    self.assertIn('1 → 3', team.inner_text())
                    card.get_by_role('combobox', name='Ветка округа Тихие дворы').select_option('0')
                    self.assertIn('не хватает 5\u00a0001', card.inner_text())
                    card.get_by_role('combobox', name='Ветка округа Тихие дворы').select_option('auto')
                    page.locator('#dc-strategy-transfer').uncheck()
                    self.assertNotIn('Ирина', team.inner_text())
                    self.assertIn('не хватает 5\u00a0001', card.inner_text())
                    page.locator('#dc-strategy-transfer').check()
                    page.locator('#dc-strategy-reset').check()
                    self.assertIn('≈ 26\u00a0000', card.inner_text())
                    page.locator('#dc-strategy-sort').select_option('people')
                    self.assertIn('Кошачий неон', page.locator('#dc-strategy-list article').first.inner_text())
                    page.locator('#dc-strategy-search').fill('Без снимка')
                    self.assertEqual(page.locator('#dc-strategy-list article').count(), 1)
                    self.assertIn('Ожидаем свежий рейтинг', page.locator('#dc-strategy-list').inner_text())
                    self.assertLessEqual(page.evaluate('document.documentElement.scrollWidth'), width)

                    page.locator('#dc-strategy-search').fill('')
                    page.evaluate('openStrategyFixture(false)')
                    page.locator('[data-dc-tab=strategy]').click()
                    page.wait_for_function("document.querySelectorAll('#dc-strategy-list article').length === 3")
                    self.assertTrue(page.locator('#dc-strategy-settings').is_hidden())
                    card.get_by_role('button', name='Ветки и состав').click()
                    self.assertIn('доступен руководству', card.inner_text())
                    self.assertEqual(card.locator('.dc-strategy-team').count(), 0)
                    page.close()
            browser.close()


if __name__ == '__main__':
    unittest.main()
