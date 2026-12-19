import shutil
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class DistrictStrategyBrowserTest(unittest.TestCase):
    def test_selected_team_projection_and_legacy_sections(self):
        html = (ROOT / 'cabinet/index.html').read_text()
        start = html.index('<section class="cab-panel" data-cab-panel="districts"')
        end = html.index('<section class="cab-panel" data-cab-panel="site-stats"', start)
        markup = html[start:end].replace('data-cab-panel="districts" hidden', 'data-cab-panel="districts"')
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True, executable_path=shutil.which('chromium') or None, args=['--no-sandbox'])
            for width, old_section in ((320,'regions'),(1000,'strategy')):
                with self.subTest(width=width, old_section=old_section):
                    page = browser.new_page(viewport={'width': width, 'height': 820})
                    page.set_default_timeout(6000)
                    page.route('https://cabinet.test/**', lambda route: route.fulfill(body='<title>Cabinet</title>', content_type='text/html'))
                    page.goto('https://cabinet.test/?tab=districts&section='+old_section)
                    page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}</style>' + markup)
                    page.add_style_tag(path=str(ROOT / 'cabinet/districts.css'))
                    page.add_script_tag(path=str(ROOT / 'assets/district-freshness.js'))
                    page.add_script_tag(path=str(ROOT / 'cabinet/district-strategy.js'))
                    page.add_script_tag(path=str(ROOT / 'cabinet/districts.js'))
                    page.evaluate("""() => {
                      const now = Math.floor(Date.now()/1000), ends_at=now+120000;
                      const node = (id,kind,entries) => ({id,kind,entries,start_round:1,rounds:1});
                      const graph = (op,nodes,routes) => ({operation:op,captured_at:now,ends_at,nodes,routes});
                      const rows = [{rank:1,name:'Соперник',points:9999},{rank:2,name:'Второй',points:1000},{rank:3,name:'Третий',points:500}];
                      const base = {income:[{currency_id:'cur_alliance',quantity:625}],top:rows,gap:10000,ours:0,ranking_at:now,fresh:true,ends_at};
                      const a = {...base,id:'a',city:'Москва',name:'Тихие дворы',gap:0,ours:21000,
                        graph:graph('a1',[node(1,0,5),node(2,1,8),node(3,2,3)],[[1,3],[1,2]])};
                      const b = {...base,id:'b',city:'Токио',name:'Кошачий неон',
                        graph:graph('b1',[node(11,0,5),node(12,1,4),node(13,2,2)],[[11,13],[11,12]])};
                      const c = {...base,id:'c',income:[{currency_id:'cur_alliance',quantity:250}],city:'Окленд',name:'Без снимка',fresh:false,gap:null,graph:null,top:[]};
                      const players=[
                        {key:'boris',nickname:'Борис',district:'a',points:13000,finished:[1,2],exact:true},
                        {key:'irina',nickname:'Ирина',district:'a',points:8000,finished:[1,3],exact:true},
                        {key:'unset',nickname:'Запасной',district:'a',points:9000,finished:[],exact:false}
                      ];
                      const preset=[{name:'Борис',key:'boris'},{name:'Ирина',key:'irina'},{name:'Неизвестный',key:null}];
                      window.openStrategyFixture = manage => hkDistrictCabinet.open(async route => {
                        if(route==='/district-strategy')return {schema_version:1,generated_at:now,districts:[a,b,c],
                          can_plan:manage,team_players:manage?players:[],preset:manage?preset:[]};
                        throw Error('other endpoint mocked');
                      }, manage);
                      openStrategyFixture(true);
                    }""")
                    page.wait_for_function("document.querySelectorAll('#dc-strategy-list article').length === 3")
                    self.assertTrue(page.locator('[data-dc-panel=strategy]').is_visible())
                    self.assertEqual(page.locator('[data-dc-tab=regions], [data-dc-panel=regions]').count(),0)
                    page.locator('#dc-strategy-gold').select_option('625')
                    self.assertEqual(page.locator('#dc-strategy-list article').count(),2)
                    page.locator('#dc-strategy-gold').select_option('')
                    card = page.locator('#dc-strategy-list article').filter(has_text='Кошачий неон')
                    self.assertEqual(card.locator('.dc-strategy-podium li').count(), 3)
                    self.assertIn('8 999',card.locator('.dc-close-label').inner_text().replace(chr(160),' '))
                    self.assertEqual(page.locator('.dc-close-race').count(),2)
                    self.assertIn('16\u00a0000', card.inner_text())
                    self.assertIn('хватает по оценке', card.inner_text())
                    self.assertIn('21\u00a0000 очков сейчас',page.locator('#dc-strategy-team-summary').inner_text())
                    card.get_by_role('button', name='Ветки и состав').click()
                    team=card.locator('.dc-strategy-team')
                    self.assertIn('Борис · ≈ 9\u00a0000',team.inner_text())
                    self.assertIn('Ирина · ≈ 7\u00a0000',team.inner_text())
                    self.assertIn('под риском сброса',team.inner_text())
                    self.assertNotIn('Запасной',team.inner_text())
                    card.get_by_role('combobox', name='Ветка округа Кошачий неон').select_option('0')
                    self.assertIn('12\u00a0000',card.inner_text())
                    card.get_by_role('combobox', name='Ветка округа Кошачий неон').select_option('auto')
                    page.locator('#dc-strategy-settings summary').click()
                    self.assertIn('Неизвестный',page.locator('#dc-strategy-missing').inner_text())
                    page.get_by_role('button',name='Убрать из состава: Борис').click()
                    self.assertIn('7\u00a0000 · ниже цели',card.inner_text())
                    page.locator('#dc-strategy-player').select_option('unset')
                    page.locator('#dc-strategy-add').click()
                    self.assertIn('оценка при полной исходной ветке',team.inner_text().lower())
                    page.locator('#dc-strategy-restore').click()
                    self.assertIn('16\u00a0000',card.inner_text())
                    page.locator('#dc-strategy-search').fill('Без снимка')
                    self.assertEqual(page.locator('#dc-strategy-list article').count(),1)
                    self.assertIn('Ожидаем свежий рейтинг',page.locator('#dc-strategy-list').inner_text())
                    self.assertLessEqual(page.evaluate('document.documentElement.scrollWidth'),width)

                    page.locator('#dc-strategy-search').fill('')
                    page.evaluate('openStrategyFixture(false)')
                    page.wait_for_function("document.querySelectorAll('#dc-strategy-list article').length === 3")
                    self.assertTrue(page.locator('#dc-strategy-settings').is_hidden())
                    card.get_by_role('button',name='Ветки и состав').click()
                    self.assertIn('доступен руководству',card.inner_text())
                    self.assertEqual(card.locator('.dc-strategy-team').count(),0)
                    page.close()
            browser.close()


if __name__ == '__main__':
    unittest.main()
