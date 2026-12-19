"""Public standings must not require a cabinet session or a strategy request."""
import shutil
import unittest
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]


class PublicStandingsTest(unittest.TestCase):
    def test_public_views(self):
        requests=[]
        def handle(route):
            url=urlsplit(route.request.url)
            if url.hostname=='tk.test':
                file=ROOT/url.path.lstrip('/')
                if file.is_dir():
                    file=file/'index.html'
                if file.is_file():
                    return route.fulfill(path=file)
            if url.path.startswith('/api/v1/cabinet/'):
                requests.append('private')
            if url.path!='/api/v1/public/district-standings':
                return route.abort()
            requests.append(url.query)
            past=url.query=='week=previous'
            def row(name,gap):
                rank=[dict(rank=1,name='<b>TK</b>',points=4000000,tk=True)]
                if gap is not None:
                    rank.append(dict(rank=2,name='Other',points=4000000-gap,tk=False))
                return dict(gold_per_hour=625 if gap==0 else 250,city='Москва',name=name,ranking=rank,complete=True,final=past,captured_at=1797338371)
            districts=[row('Один',None),row('Порог',3000000),row('Близко',2999999),row('Ничья',0)]
            leaders=[dict(rank=1,name='One',points='9007199254740993',regions=4),
                     dict(rank=2,name='Other',points=8000000,regions=3)]
            return route.fulfill(headers={'Access-Control-Allow-Origin':'*'},json=dict(
                schema_version=1,archive=past,starts_at=1796731200,ends_at=1797336000,
                generated_at=1797338900,districts=districts,
                by_gold={'625':dict(covered_districts=1,total_districts=1,final_districts=int(past),complete=True,
                        ranking=[dict(rank=1,name='Fourth',points=11,regions=1)]),
                    '250':dict(covered_districts=3,total_districts=3,final_districts=3 if past else 0,complete=True,ranking=leaders)},
                aggregate=dict(covered_districts=4,
                total_districts=4,complete=past,stale_count=0 if past else 1,oldest_stale_at=None if past else 1797320000,final_districts=4 if past else 0,ranking=leaders)))
        with sync_playwright() as pw:
            b=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=['--no-sandbox'])
            p=b.new_page(locale='ru-RU',viewport={'width':320,'height':750})
            p.route('**/*',handle)
            p.goto('https://tk.test/wars/')
            p.locator('.war-tabs a[href="../districts/"]').click()
            expect(p.locator('.district h2')).to_have_text(['Ничья','Близко','Порог','Один'])
            expect(p.locator('.district.close')).to_have_count(2)
            self.assertEqual(p.locator('.district li span b').count(),0)
            expect(p.locator('#status')).to_contain_text('Старше двух часов — 1')
            p.locator('#gold').select_option('625')
            expect(p.locator('.district h2')).to_have_text(['Ничья'])
            expect(p.locator('.gold')).to_contain_text('625')
            p.locator('#overall-view').click()
            expect(p.locator('.board tbody tr')).to_have_count(1)
            expect(p.locator('.board')).to_contain_text('Fourth')
            p.locator('#district-view').click()
            p.locator('#previous').click()
            expect(p.locator('.district h2')).to_have_text(['Ничья'])
            self.assertIn('gold=625',p.url)
            p.locator('#gold').select_option('250')
            expect(p.locator('.district')).to_have_count(3)
            p.locator('#gold').select_option('')
            expect(p.locator('#status')).not_to_contain_text('Старше двух часов')
            expect(p.locator('.district footer').first).to_have_text('Итог из игры')
            p.locator('#overall-view').click()
            self.assertIn('week=previous',p.url)
            expect(p.locator('.board tbody tr')).to_have_count(2)
            self.assertEqual(''.join(p.locator('.board tbody tr').first.locator('td').last.inner_text().split()),'9007199254740993')
            p.locator('#query').fill('other')
            expect(p.locator('.board tbody tr td').first).to_have_text('2')
            self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'),320)
            self.assertEqual(requests,['week=current','week=previous'])
            p.reload()
            expect(p.locator('.board tbody tr')).to_have_count(2)
            self.assertEqual(requests[-1],'week=previous')
            p.goto('https://tk.test/wars/standings/?view=overall&week=previous&gold=625')
            expect(p.locator('.board')).to_contain_text('Fourth')
            self.assertIn('/districts/?view=overall&week=previous&gold=625',p.url)
            b.close()
