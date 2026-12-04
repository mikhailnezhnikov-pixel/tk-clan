"""Renderer tests; all coordinates/rankings are synthetic, no live game calls."""
import shutil
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]

class MapOverlayTest(unittest.TestCase):
    def test_projection_and_lifecycle(self):
        with sync_playwright() as pw:
            b=pw.chromium.launch(headless=True,executable_path=shutil.which("chromium") or None,args=["--no-sandbox"])
            p=b.new_page(viewport={"width":800,"height":600})
            p.set_content('<div id="map" style="position:relative;width:780px;height:540px;background:#273340"></div>')
            p.add_script_tag(path=str(ROOT/"districts/map-overlay.js"))
            p.evaluate("""() => {
              const host=document.querySelector('#map');
              window.offset=0;window.unsub=0;window.mapMove=null;
              window.overlay=HKDistrictRankingOverlay.mount({host,mapId:'fixture-map',coordinateSpace:'fixture-space',
                project:p=>({x:p.x+offset,y:p.y}),subscribe:cb=>{mapMove=cb;return ()=>{unsub++;mapMove=null;}}});
              const ranked=Array.from({length:5},(_,i)=>({rank:i+1,name:'Тестовый клан '+(i+1),points:i===0?0:i===1?null:100-i}));
              const one={district_id:'a',name:'Тест А',ranking_complete:true,ranking:ranked,map_anchor:{map_id:'fixture-map',coordinate_space:'fixture-space',x:200,y:100}};
              const two={...one,district_id:'b',name:'Тест Б',map_anchor:{...one.map_anchor,x:550,y:280}};
              window.fixture={schema_version:1,districts:[one,two,
                {...one,district_id:'missing',map_anchor:null},
                {...one,district_id:'partial',ranking_complete:false},
                {...one,district_id:'wrong-space',map_anchor:{...one.map_anchor,coordinate_space:'other'}},
                {...one,district_id:'off-map',map_anchor:{...one.map_anchor,x:1000}}]};
              overlay.setSnapshot(fixture);
            }""")
            p.wait_for_function("document.querySelector('[data-district-id=a]').style.left==='200px'")
            self.assertEqual(p.locator(".hk-district-ranking:visible").count(),2)
            self.assertEqual(p.locator("[data-district-id=a] li:visible").count(),5)
            self.assertEqual(p.locator("[data-district-id=a] li span:last-child").nth(0).inner_text(),"0")
            self.assertEqual(p.locator("[data-district-id=a] li span:last-child").nth(1).inner_text(),"—")
            self.assertEqual(p.locator(".hk-district-ranking-layer").evaluate("el=>getComputedStyle(el).pointerEvents"),"none")
            p.evaluate("offset=30;mapMove()")
            p.wait_for_function("document.querySelector('[data-district-id=a]').style.left==='230px'")
            p.evaluate("overlay.setView({mapId:'fixture-map',coordinateSpace:'fixture-space',compact:true})")
            p.wait_for_function("document.querySelector('[data-district-id=a]').dataset.compact==='true'")
            self.assertEqual(p.locator("[data-district-id=a] li:visible").count(),1)
            self.assertIn("+4",p.locator("[data-district-id=a] .hk-rank-more").inner_text())
            p.evaluate("overlay.setView({mapId:'other-map',coordinateSpace:'fixture-space'})")
            p.wait_for_function("document.querySelector('[data-district-id=a]').hidden")
            self.assertEqual(p.locator(".hk-district-ranking:visible").count(),0)
            p.evaluate("overlay.setSnapshot({schema_version:1,districts:[]})")
            self.assertEqual(p.locator(".hk-district-ranking").count(),0)
            p.evaluate("overlay.dispose();overlay.dispose()")
            self.assertEqual(p.locator(".hk-district-ranking-layer").count(),0)
            self.assertEqual(p.evaluate("unsub"),1)
            b.close()

if __name__=="__main__":unittest.main()
