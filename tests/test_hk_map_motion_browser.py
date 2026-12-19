"""Reproject the same roof on consecutive map renders, without advancing a timer."""
import shutil
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "baseline/topking/HamsterKingMobile.current.user.js"


class MapMotion(unittest.TestCase):
    def test_drag_zoom_and_visibility(self):
        src = SCRIPT.read_text()
        bands = src[src.index("const mapForecastBands="):src.index("function mapForecastBand(")]
        start = src.index("function mapHintSprite(")
        render = src[start:src.index("function mapNativeHintsDraw(", start)]
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium") or None,
                                         headless=True, args=["--no-sandbox"])
            page = browser.new_page(viewport={"width": 390, "height": 780}, device_scale_factor=2)
            page.set_content('<div style="position:relative"><canvas width="390" height="780"></canvas></div>')
            page.add_script_tag(content=bands + render)
            result = page.evaluate("""() => {
              const native = document.querySelector("canvas");
              const matrix = new Float64Array(16);
              let dx = 0, dy = 0, zoom = 1, projections = 0;
              window.mapNativeHintsDistrictVisible = () => true;
              const map = {
                getCenter: () => ({lng: 0}), getCanvas: () => native,
                transform: {pixelMatrix: matrix, coordinatePoint({x,y},z) {
                  projections++;
                  return {x:x*200*zoom + dx, y:y*400*zoom + dy - z};
                }}
              };
              const state = {map, controller:{mode:1, isHidden:false},
                hintFeatures:[{properties:{band:0, height:9, mercator:[.5,.5]},
                  geometry:{coordinates:[0,0]}}]};
              const paint = () => mapNativeHintsRender(state);
              const pixel = (x,y) => Array.from(state.hintsCanvas.getContext("2d")
                .getImageData(Math.round(x*2),Math.round(y*2),1,1).data);
              Date.now = () => 1000;
              paint();
              let missed = 0;
              for (let frame=1; frame<=32; frame++) {
                dx = matrix[12] = frame*3.25;
                dy = matrix[13] = -frame*2;
                zoom = matrix[0] = 1+frame/100;
                paint();
                if (pixel(100*zoom+dx,200*zoom+dy-9).join()!=="66,237,134,255") missed++;
              }
              const oldAlpha = pixel(100,191)[3], before = projections;
              paint();
              const skippedStatic = before===projections;
              state.controller.isHidden=true;
              paint();
              const hidden = state.hintsCanvas.hidden;
              state.controller.isHidden=false;
              native.style.width='360px';
              paint();
              return {missed, oldAlpha, skippedStatic, hidden, width:state.hintsCanvas.width,
                overlays:document.querySelectorAll('canvas[aria-hidden]').length};
            }""")
            browser.close()
        self.assertEqual(result, dict(missed=0, oldAlpha=0, skippedStatic=True,
                                      hidden=True, width=720, overlays=1))

    def test_dense_overlay_reuses_pan_and_refreshes_on_changes(self):
        src = SCRIPT.read_text()
        bands = src[src.index("const mapForecastBands="):src.index("function mapForecastBand(")]
        start = src.index("function mapHintSprite(")
        render = src[start:src.index("function mapNativeHintsDraw(", start)]
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium") or None,
                                         headless=True, args=["--no-sandbox"])
            page = browser.new_page(viewport={"width": 390, "height": 780}, device_scale_factor=2)
            page.set_content('<div style="position:relative"><canvas width="390" height="780"></canvas></div>')
            page.add_script_tag(content=bands + render)
            result = page.evaluate("""() => {
              const native = document.querySelector("canvas");
              const matrix = new Float64Array(16);
              let dx = 0, dy = 0, projections = 0, scale = 1;
              window.mapNativeHintsDistrictVisible = () => true;
              const map = {
                getCenter: () => ({lng: 0}), getCanvas: () => native,
                transform: {zoom:1, pixelMatrix:matrix, coordinatePoint({x,y},z) {
                  projections++;
                  return {x:x*200*scale + dx, y:y*400*scale + dy - z};
                }}
              };
              const state = {map, controller:{mode:1, isHidden:false},
                hintFeatures:Array.from({length:250}, (_,i)=>({properties:{band:0,
                  height:9, mercator:i ? [.1+i/1000,.8] : [.5,.5]}}))};
              function paint(x,y) {
                dx = matrix[12] = x;
                dy = matrix[13] = y;
                projections = 0;
                mapNativeHintsRender(state);
                return projections;
              }
              const first = paint(0,0), canvas = state.hintsCanvas;
              function alpha(x,y) {
                const r=canvas.getBoundingClientRect(), n=native.getBoundingClientRect();
                return canvas.getContext("2d").getImageData(
                  Math.round((x+n.left-r.left)*2),Math.round((y+n.top-r.top)*2),1,1).data[3];
              }
              const pan = paint(13.25,-22);
              const aligned = alpha(113.25,169)===255 && alpha(100,191)===0;
              const still = paint(13.25,-22);
              const far = paint(120,-30);
              scale = matrix[0] = 1.15;
              const perspective = paint(121,-30);
              map.transform.zoom = matrix[1] = 2;
              const zoom = paint(122,-30);
              const afterZoom = alpha(237,191)===255;
              state.hintFeatures = state.hintFeatures.slice(1);
              const filtered = paint(122,-30);
              return {first, cheap:pan>0 && pan<30, aligned, still, far:far>=250,
                perspective:perspective>=250, zoom:zoom>=250, afterZoom,
                filtered:filtered>=249 && alpha(237,191)===0,
                transparent:canvas.style.pointerEvents==='none'};
            }""")
            browser.close()
        self.assertEqual(result, dict(first=250, cheap=True, aligned=True, still=0, far=True,
                                      perspective=True, zoom=True, afterZoom=True,
                                      filtered=True, transparent=True))
