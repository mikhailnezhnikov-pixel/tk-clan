"""Private roster display must not turn a planned assignment into a result."""
import shutil
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class RosterTest(unittest.TestCase):
    def test_owner_reports_and_refresh(self):
        html = (ROOT / 'cabinet/index.html').read_text()
        start = html.index('<section class="cab-panel" data-cab-panel="districts"')
        end = html.index('<section class="cab-panel" data-cab-panel="site-stats"', start)
        errors = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True, executable_path=shutil.which('chromium') or None,
                                         args=['--no-sandbox'])
            p = browser.new_page(viewport={'width': 320, 'height': 820})
            p.on('pageerror', lambda e: errors.append(str(e)))
            p.set_content('<style>body{margin:0}*{box-sizing:border-box}</style>' +
                          html[start:end].replace('data-cab-panel="districts" hidden','data-cab-panel="districts"'))
            p.add_style_tag(path=str(ROOT/'cabinet/districts.css'))
            p.add_script_tag(path=str(ROOT/'assets/district-freshness.js'))
            p.add_script_tag(path=str(ROOT/'cabinet/districts.js'))
            p.evaluate("""() => {
              const now=Math.floor(Date.now()/1000),end=now+8000;
              const days=Array.from({length:7},()=>({passes:[0,0,0],nodes:[],extra:[0,0,0],steps:[]}));
              const plan={schema_version:1,starts_at:end-604800,ends_at:end,total_members:2,pending:[],rats:[],
                groups:[{title:'Округ',id:'a',players:[{name:'One',nickname:'One',days},
                  {name:'Two',nickname:'Two',days,progress:{observed_at:now-5,region:'a',finished:[1,2]}}]}]};
              window.detail={district_id:'a',operation_id:'first',ends_at:end,captured_at:now-87000,
                owner_status:'owned',owner:{name:'Клан владельца'}};
              window.team={district_id:'a',city:'Москва',name:'Гаражный кооператив',owned:false,rank:1,
                 owner_status:'owned',points:27634870,players:null,players_at:null};
              hkDistrictCabinet.open(async path=>{
                if(path==='/district-plan'){await new Promise(r=>setTimeout(r,80));return {plan};}
                if(path==='/district-rankings')return JSON.parse(JSON.stringify({schema_version:1,districts:[detail],
                  top_king:{clan_id:'tk',owned:0,ranked:1,members_covered:team.players?1:0,districts:[team]}}));
                throw Error('unexpected path');
              });
            }""")
            p.locator('[data-dc-tab=team]').click()
            card=p.locator('#dc-tk-list details')
            card.locator('summary').click()
            expect(card).to_contain_text('Владелец — Клан владельца')
            expect(card).to_contain_text('1 место')
            expect(card).to_contain_text('Рейтинг устарел')
            expect(card.locator('.dc-roster-names')).to_have_text('One, Two')
            expect(card.locator('.dc-roster-report b')).to_have_text('Two')
            expect(card.locator('.dc-table')).to_have_count(0)
            self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'),320)
            refresh=p.locator('#dc-refresh')
            p.evaluate("""() => {
              detail.owner.name='Новый владелец';
              team.players_at=detail.captured_at=Math.floor(Date.now()/1000);
              team.players=[{rank:1,name:'Actual',points:987}];
            }""")
            refresh.click()
            expect(card).to_contain_text('Новый владелец')
            expect(card.locator('.dc-table')).to_be_visible()
            expect(card.locator('.dc-table')).to_contain_text('Actual')
            expect(card.locator('.dc-roster-names')).to_have_count(0)
            p.evaluate("team.players=team.players_at=null")
            refresh.click()
            expect(card).to_contain_text('Последний состав')
            expect(card.locator('.dc-table')).to_contain_text('Actual')
            p.evaluate("detail.operation_id='second'; detail.ends_at+=604800")
            refresh.click()
            expect(card.locator('.dc-table')).to_have_count(0)
            expect(card.locator('.dc-roster-names')).to_have_count(0)
            expect(card.locator('.dc-roster-report')).to_have_count(0)
            p.evaluate("hkDistrictCabinet.close()")
            expect(card).to_have_count(0)
            self.assertEqual(errors,[])
            browser.close()
