import shutil
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class WeekPlanBrowserTest(unittest.TestCase):
    def test_personal_actions_results_and_mobile_navigation(self):
        html = (ROOT / 'cabinet/index.html').read_text()
        start = html.index('<section class="cab-panel" data-cab-panel="districts"')
        end = html.index('<section class="cab-panel" data-cab-panel="site-stats"', start)
        markup = html[start:end].replace('data-cab-panel="districts" hidden', 'data-cab-panel="districts"')
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True, executable_path=shutil.which('chromium') or None, args=['--no-sandbox'])
            for width in (320, 390):
                with self.subTest(width=width):
                    page = browser.new_page(viewport={'width': width, 'height': 760})
                    page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}*{box-sizing:border-box}</style>' + markup)
                    page.add_style_tag(path=str(ROOT / 'cabinet/districts.css'))
                    page.add_script_tag(path=str(ROOT / 'cabinet/districts.js'))
                    page.evaluate("""() => {
                      const now = Math.floor(Date.now()/1000);
                      const step = (node, kind, entries, shortage=0) => ({
                        node, kind, entries, shortage, conditional: Boolean(shortage), start_round: 150, min_levels: 3
                      });
                      const days = [
                        {passes:[1,0,0], nodes:[1], extra:[0,0,0], steps:[step(1,0,1)]},
                        {passes:[0,0,2], nodes:[2], extra:[0,7,0], steps:[step(2,2,2),step(3,1,7,7)]},
                        ...Array.from({length:5}, () => ({passes:[0,0,0],nodes:[],extra:[0,0,0],steps:[]}))
                      ];
                      const data = {
                        schema_version:1, starts_at:now-100, ends_at:now+604700, total_members:3,
                        pending:['Ожидаем игрока'], rats:[{name:'Игрок A',remaining:2,maximum:5,fresh:true},{name:'Игрок B',fresh:false}],
                        groups:[
                          {id:'a',actual_points:321,score_at:now,tempo:{from:now-86400,to:now,finish:700},
                           title:'Москва — Тихие дворы',players:[{name:'Игрок A',nickname:'A',days,pool_score:200,progress:{points:123,fresh:true,region:'a',finished:[1]}}]},
                          {id:'b',title:'Москва — Гаражный кооператив',players:[{name:'Игрок B',nickname:'B',days,pool_score:4000}]}
                        ]
                      };
                      hkDistrictCabinet.open(async path => {
                        if(path==='/district-plan')return {plan:data,viewer_nickname:'A',assignment:{
                          schema_version:1,starts_at:data.ends_at,ends_at:data.ends_at+604800,
                          lapland:'Север',lapland_turn:data.ends_at+86400,
                          groups:[{moscow:'Первый',players:['Боец А']},{moscow:'Второй',players:['Боец Б']},
                                  {moscow:null,players:['Третий']}]
                        }};
                        throw Error('rankings unavailable');
                      });
                    }""")
                    page.wait_for_function("document.querySelectorAll('#dc-plan-personal .dc-plan-step').length===1")
                    roster = page.locator('#dc-assignment')
                    self.assertIn('все 3 игрок', roster.inner_text())
                    self.assertEqual(roster.locator('summary').count(), 3)
                    search = roster.locator('input')
                    search.fill('ТРЕТ')
                    self.assertEqual(roster.locator('li:visible').all_text_contents(), ['Третий'])
                    self.assertIn('Только Лапландия', roster.inner_text())
                    search.fill('')
                    self.assertEqual(page.locator('#dc-plan-player').input_value(), 'A')
                    self.assertEqual(page.locator('[data-dc-panel]:visible').count(), 1)
                    self.assertIn('2/3', page.locator('#dc-plan-status').inner_text())
                    self.assertIn('Ожидаем игрока', page.locator('#dc-plan-pending').inner_text())
                    self.assertIn('Очки в игре: 123', page.locator('#dc-plan-personal').inner_text())
                    self.assertIn('✓ Узел 1 · Обычная Яма ×1', page.locator('#dc-plan-personal').inner_text())
                    self.assertIn('Старт с раунда 150', page.locator('#dc-plan-personal').inner_text())
                    page.locator('#dc-plan-day').select_option('2')
                    self.assertIn('Яма банд ×2', page.locator('#dc-plan-personal').inner_text())
                    self.assertIn('не хватает 7 заходов', page.locator('#dc-plan-personal').inner_text())
                    page.locator('#dc-plan-day').select_option('0')
                    self.assertEqual(page.locator('.dc-plan-day-card').count(), 7)
                    page.locator('#dc-plan-player').select_option('B')
                    self.assertIn('Гаражный кооператив', page.locator('#dc-plan-personal').inner_text())
                    page.locator('[data-dc-tab=team]').click()
                    self.assertIn('321 очков', page.locator('#dc-plan-summary').inner_text())
                    self.assertNotIn('≈ 700', page.locator('#dc-plan-summary').inner_text())
                    self.assertTrue(page.locator('#dc-plan-summary details').first.locator('p').is_hidden())
                    page.locator('[data-dc-tab=rats]').click()
                    self.assertIn('2 / 5', page.locator('#dc-rat-list').inner_text())
                    self.assertIn('Нет данных', page.locator('#dc-rat-list').inner_text())
                    self.assertTrue(page.locator('[data-dc-tab=limits]').is_hidden())
                    self.assertLessEqual(page.evaluate('document.documentElement.scrollWidth'), width)
                    page.evaluate('hkDistrictCabinet.close()')
                    self.assertEqual(roster.text_content(), '')
                    self.assertEqual(page.locator('#dc-plan-personal').inner_text(), '')
                    self.assertEqual(page.locator('#dc-plan-player option').count(), 0)
                    page.close()
            browser.close()


if __name__ == '__main__':
    unittest.main()
