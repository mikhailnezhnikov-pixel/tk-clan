"""Public Lapland page, fully offline fixtures."""
import os
import shutil
import unittest
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
def fixture(previous=False):
    at=1798200100
    def board(name,n=4):
        return dict(at=at,prizes=None if name=='Clan' else dict(at=at,tiers=[
            dict(basis='rank',min=1,max=2,personal=[dict(id='cur_prem',count=35)],clan=[dict(id='cur_alliance',count=250)] if name=='Rivals' else []),
            dict(basis='score',min=100,max=None,personal=[dict(id='cur_cap',count=15)]),
            *([dict(basis='score',min=500,max=None,personal=[dict(id='item_bsn_tier3_ss_plus_fix2_pitnrg_t5',count=2)]),
               dict(basis='bonus',min=100,max=None,personal=[dict(id='item_lootbox_bsn_r1t2',count=1)])] if name=='Player' else [])]),rows=[dict(rank=i,name='Top King' if i==2 and name=='Clan' else name+' '+str(i),
                 score=1000000000-i*25000,change=2 if i==3 else None,gain=40,tk=i==2 and name=='Clan',count=1)
                 for i in range(1,n+1)])
    names=['Ёлочная площадь','Снежный лес','Деревня Санты','Берег фонарей','Оленьи тропы']
    return dict(schema_version=1,starts_at=1797507000,ends_at=1799926200,generated_at=at+60,
      metadata_at=at,current_week=2,week=1 if previous else 2,week_end=at+50000,
      clans=board('Clan',80),players=board('Player'),weekly=dict(covered=4,rows=board('Previous' if previous else 'Weekly')['rows']),
      districts=[dict(index=i+1,name=name,clans=board('Rivals'),players=board('Player'),weekly=board('District'),
          gold=250,owner='Clan') for i,name in enumerate(names)])
class LaplandBrowserTest(unittest.TestCase):
 def test_tabs_filters_and_week(self):
    errors=[];fail=False
    def handle(route):
        u=urlsplit(route.request.url)
        if u.hostname=='cdn-prod-art.hwgame.cloud':
            return route.fulfill(path=ROOT/'assets/game-rewards/cur_prem_icon.png')
        if u.hostname=='tk.test':
            p=ROOT/u.path.lstrip('/')
            if p.is_dir():p=p/'index.html'
            if p.is_file():return route.fulfill(path=p)
        if u.path=='/api/v1/public/lapland':
            doc=fixture(u.query=='week=1')
            sample=doc['districts'][4]
            sample['players']['prizes']['tiers']=[]
            sample['weekly']['prizes']['tiers']=[dict(basis='rank',min=1,max=3,personal=[dict(id='item_bsn_tier3_ss')])]
            return route.fulfill(headers={'Access-Control-Allow-Origin':'*'},status=503 if fail else 200,json=doc)
        return route.abort()
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=['--no-sandbox'])
        p=b.new_page(locale='ru-RU',viewport={'width':360,'height':820})
        p.set_default_timeout(3800)
        p.route('**/*',handle)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto('https://tk.test/')
        expect(p.locator('a[href*="treasure-map"]')).to_have_count(0)
        expect(p.locator('a[data-site-nav="lapland"]').first).to_be_attached()
        expect(p.locator('.portal-card').first).to_be_attached()
        if os.getenv('SHOT'):p.screenshot(path=os.environ['SHOT']+'/home.png')
        p.locator('.winter-tab').click()
        expect(p.locator('#leader')).to_have_text('Clan 1')
        expect(p.locator('#gap')).to_have_text('25 000')
        self.assertNotIn('ТК',p.locator('main').inner_text())
        self.assertEqual(p.locator('.ours').count(),0)
        expect(p.locator('.places button')).to_have_count(6)
        expect(p.locator('.places .rate')).to_have_count(5)
        expect(p.locator('tbody tr')).to_have_count(50)
        expect(p.locator('tbody tr:nth-child(2) td:last-child')).to_have_text('584')
        if os.getenv('SHOT'):p.screenshot(path=os.environ['SHOT']+'/mobile.png')
        for w in [320,390,980,1280]:
            p.set_viewport_size(dict(width=w,height=880))
            if w==1280 and os.getenv('SHOT'):p.screenshot(path=os.environ['SHOT']+'/wide.png')
            self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'),w)
            self.assertLessEqual(p.locator('#results').evaluate('e=>e.scrollWidth-e.clientWidth'),1)
        p.locator('#more').click()
        expect(p.locator('tbody tr')).to_have_count(80)
        p.locator('#query').fill('KING')
        expect(p.locator('tbody tr')).to_have_count(1)
        p.locator('[data-area="1"]').click()
        expect(p.locator('tbody tr').first.locator('.prize-chip .extra')).to_have_text('+2')
        p.locator('tbody tr').first.locator('.prize-chip').click()
        expect(p.locator('#prize-dialog')).to_contain_text('Монеты Альянса')
        expect(p.locator('#prize-dialog')).to_contain_text('Кристаллы')
        p.keyboard.press('Escape')
        p.locator('#district-rewards summary').click()
        expect(p.locator('#tier-list')).to_contain_text('Место 1–2')
        expect(p.locator('#tier-list')).to_contain_text('Очки 100+')
        p.locator('[data-mode=players]').click()
        expect(p.locator('#businesses')).to_contain_text('Синдикат Возможностей')
        expect(p.locator('#businesses')).to_contain_text('Бонус за очки')
        expect(p.locator('#businesses')).to_contain_text('A-Бизнес')
        expect(p.locator('.prize-chip img').first).to_have_attribute('alt','Синдикат Возможностей 3⬟')
        expect(p.locator('.has-business .extra').first).to_have_text('+1')
        p.locator('.has-business').first.click()
        expect(p.locator('#contents')).to_contain_text('Кристаллы')
        expect(p.locator('#contents')).to_contain_text('Очки 500+')
        expect(p.locator('#contents .business-description')).to_contain_text('Тир 5')
        expect(p.locator('#contents .item')).to_have_count(2)
        expect(p.locator('#contents .item b').last).to_have_text('2')
        p.keyboard.press('Escape')
        for w in [320,390,1280]:
            p.set_viewport_size(dict(width=w,height=880))
            self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'),w)
            self.assertLessEqual(p.locator('#results').evaluate('e=>e.scrollWidth-e.clientWidth'),1)
        p.locator('[data-area="5"]').click()
        expect(p.locator('#weekly-prizes')).to_be_visible()
        expect(p.locator('#business-list')).to_contain_text('Неделя 2')
        expect(p.locator('#business-list .item b')).to_have_count(0)
        expect(p.locator('tbody .has-business')).to_have_count(0)
        p.locator('#weekly-prizes').click()
        expect(p.locator('tbody .has-business')).to_have_count(3)
        p.locator('tbody .has-business').first.click()
        expect(p.locator('#contents')).to_contain_text('Синдикат Возможностей')
        expect(p.locator('#contents .item b')).to_have_count(0)
        p.keyboard.press('Escape')
        p.locator('[data-area="0"]').click()
        p.locator('[data-mode=weekly]').click()
        expect(p.locator('#businesses')).to_be_hidden()
        expect(p.locator('#metrics')).to_contain_text('4 / 5')
        p.locator('#week').select_option('1')
        expect(p.locator('tbody')).to_contain_text('Previous')
        p.locator('[data-area="2"]').click()
        expect(p.locator('#heading')).to_have_text('Снежный лес')
        expect(p.locator('tbody')).to_contain_text('District')
        p.locator('[data-mode=players]').click()
        expect(p.locator('tbody')).to_contain_text('Player')
        fail=True
        p.locator('#refresh').click()
        expect(p.locator('#status')).to_contain_text('Обновление не удалось')
        expect(p.locator('tbody')).to_contain_text('Player')
        self.assertEqual(errors,[])
        b.close()

class WeeklyBusinessRankTest(unittest.TestCase):
 def test_ranges_and_district_placement(self):
    doc=fixture(previous=True)
    doc.update(week_start=1797507000,week=1,current_week=1,starts_at=1797507000)
    ranks=[1,2,3,4,6,7,10,11,20,21,50,51,100,101,500,501,1000000,1000001]
    area=doc['districts'][0]
    def row(name,rank):return dict(rank=rank,name=name,score=100)
    area['weekly']=dict(at=1797515000,rows=[row('User '+str(n),n) for n in ranks],prizes=dict(tiers=[],incomplete=True))
    area['players']=dict(at=1797515000,rows=[row('User 501',1),row('User 1',2)],prizes=dict(tiers=[]))
    doc['weekly']['rows']=[row('User 501',1),row('User 1',2)]
    doc['districts'][1]['weekly']['rows']=[row('User 1',40)]
    def handle(route):
        u=urlsplit(route.request.url)
        if u.hostname=='tk.test':
            p=ROOT/u.path.lstrip('/')
            return route.fulfill(path=p/'index.html' if p.is_dir() else p)
        if u.path=='/api/v1/public/lapland':
            return route.fulfill(headers={'Access-Control-Allow-Origin':'*'},json=doc)
        if u.hostname=='cdn-prod-art.hwgame.cloud':
            return route.fulfill(path=ROOT/'assets/game-rewards/cur_prem_icon.png')
        return route.abort()
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=['--no-sandbox'])
        p=b.new_page(locale='ru-RU',viewport={'width':320,'height':820})
        p.route('**/*',handle)
        p.goto('https://tk.test/lapland/?view=weekly&district=1')
        expect(p.locator('tbody .business-tag')).to_have_count(17)
        self.assertEqual(p.locator('tbody .business-tag').all_text_contents(),['SSS+']*7+['SSS']*4+['SS+']*4+['SS']*2)
        expect(p.locator('#business-list .business-row')).to_have_count(10)
        desc=p.locator('#business-list .business-description')
        expect(desc).to_have_count(10)
        for i,(total,fixed) in enumerate([(5,3)]*5+[(4,3),(4,2),(3,1),(3,0),(2,0)]):
            expect(desc.nth(i)).to_contain_text('Всего бонусов '+str(total))
            expect(desc.nth(i)).to_contain_text('Гарантировано '+str(fixed))
            expect(desc.nth(i)).to_contain_text('Случайных '+str(total-fixed))
        p.locator('tbody .has-business').first.click()
        expect(p.locator('#contents')).to_contain_text('Увеличение лимита токенов')
        expect(p.locator('#contents')).to_contain_text('Тир бонусов по иконке определить нельзя')
        self.assertLessEqual(p.locator('#prize-dialog').evaluate('e=>e.scrollWidth-e.clientWidth'),1)
        p.keyboard.press('Escape')
        self.assertEqual(len(set(p.locator('tbody .has-business img').evaluate_all('imgs=>imgs.map(i=>i.src)'))),6)
        p.locator('#query').fill('User 501')
        p.locator('tbody .has-business').click()
        expect(p.locator('#contents')).to_contain_text('Место в округе 501')
        expect(p.locator('#contents')).to_contain_text('501–1 000 000')
        p.keyboard.press('Escape')
        p.locator('[data-mode=players]').click()
        expect(p.locator('tbody .business-tag').first).to_have_text('SS')
        expect(p.locator('tbody .business-tag').last).to_have_text('SSS+')
        p.locator('[data-mode=weekly]').click()
        p.locator('[data-area="0"]').click()
        expect(p.locator('tbody .business-tag')).to_have_count(1)
        expect(p.locator('tbody .business-tag')).to_have_text('SS')
        area['weekly']['prizes']=dict(tiers=[dict(basis='rank',min=1,max=1,personal=[dict(id='item_bsn_tier3_ss')])])
        p.locator('[data-area="1"]').click()
        p.locator('#refresh').click()
        expect(p.locator('tbody .business-tag')).to_have_count(1)
        expect(p.locator('tbody .business-tag')).to_have_text('SS')
        b.close()
