"""Replay the Moscow cutovers offline with the site's real menu and translations."""
from datetime import datetime
import os
from pathlib import Path
import shutil
import unittest
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

SITE = "https://tk.test"
ROOT = Path(__file__).resolve().parents[1]
PORTRAIT = "top-king-new-year-2027-"


class NewYearTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        if os.getenv("TK_TEST_BROWSER") == "firefox":
            cls.browser = pw.firefox.launch()
        else:
            cls.browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
        cls.addClassCleanup(cls.browser.close)

    def visit(self, path="/", at="2026-12-27T09:00:00Z", *, width=390, reduced=False,
              missing_css=False, advance=False):
        tab = self.browser.new_page(
            viewport=dict(width=width, height=850), timezone_id="Asia/Yakutsk", locale="ru",
            reduced_motion="reduce" if reduced else "no-preference",
        )
        self.addCleanup(tab.close)
        tab.set_default_timeout(5000)
        files, errors = [], []
        tab.on("pageerror", lambda exc: errors.append(str(exc)))
        self.addCleanup(self.assertEqual, errors, [])

        def serve(route):
            url = urlsplit(route.request.url)
            if url.hostname != "tk.test":
                return route.abort()
            file = (ROOT / url.path.lstrip("/")).resolve()
            if file.is_dir():
                file /= "index.html"
            if ROOT not in file.parents or not file.is_file():
                return route.abort()
            files.append(file.name)
            if missing_css and file.name == "new-year-2027.css":
                return route.abort()
            return route.fulfill(path=file)

        tab.route("**/*", serve)
        stamp = datetime.fromisoformat(at)
        if advance:
            tab.clock.install(time=stamp)
            tab.clock.pause_at(stamp.replace(second=59))
        else:
            tab.clock.set_fixed_time(stamp)
        tab.goto(SITE + path)
        return tab, files

    def test_midnight_and_expiry_on_an_open_page(self):
        tab, _ = self.visit(at="2026-12-31T20:59:30Z", advance=True)
        self.assertIn("С наступающим", tab.inner_text("#hero-title"))
        tab.clock.fast_forward(1000)
        self.assertIn("С Новым годом", tab.inner_text("#hero-title"))
        tab.evaluate("TopKingI18n.apply('en')")
        self.assertIn("Happy New Year", tab.inner_text("#hero-title"))
        tab.clock.fast_forward(13 * 24 * 3600 * 1000 - 1)
        self.assertTrue(tab.is_visible(".ny-scene"))
        tab.clock.fast_forward(1)
        self.assertFalse(tab.locator("[data-tk-new-year],.ny-scene,.ny-snow-toggle").count())
        self.assertIn("The clan that", tab.inner_text("#hero-title"))
        self.assertIn("Hamster King", tab.inner_text(".hero-copy .lead"))
        self.assertEqual(tab.locator(".hero-copy > .winter-tab").count(), 1)
        self.assertEqual(tab.locator(".hero-actions a").count(), 1)
        self.assertEqual(tab.get_attribute('meta[name="theme-color"]', "content"), "#08090d")
        tab.evaluate("TopKingI18n.apply('ru')")
        self.assertIn("Клан, который", tab.inner_text("#hero-title"))
        self.assertIn("top-king-clan-hero-approved", tab.evaluate("getComputedStyle(document.body).backgroundImage"))

    def test_expired_fresh_load_and_missing_stylesheet(self):
        tab, files = self.visit(at="2027-01-13T21:00:00Z")
        self.assertNotIn("new-year-2027.css", files)
        self.assertFalse(any(f.startswith(PORTRAIT) for f in files))
        self.assertIn("Клан, который", tab.inner_text("#hero-title"))
        tab, _ = self.visit(missing_css=True)
        self.assertFalse(tab.locator("[data-tk-new-year],.ny-scene").count())
        self.assertIn("Клан, который", tab.inner_text("#hero-title"))
        self.assertTrue(tab.is_visible(".winter-tab"))

    def test_snow_toggle_reload_language_and_links(self):
        tab, files = self.visit()
        self.assertTrue(any(f.startswith(PORTRAIT + "small.") for f in files))
        self.assertFalse(any(f.startswith(PORTRAIT + "hero.") for f in files))
        toggle = tab.locator(".ny-snow-toggle")
        self.assertEqual(toggle.get_attribute("aria-pressed"), "true")
        toggle.click()
        tab.reload()
        self.assertEqual(toggle.get_attribute("aria-pressed"), "false")
        for code in ("en", "fa", "ru"):
            tab.click('[data-language="' + code + '"]')
            self.assertEqual(tab.locator(".ny-scene").count(), 1)
            self.assertEqual(tab.locator(".winter-tab").count(), 1)
            self.assertEqual(toggle.get_attribute("aria-pressed"), "false")
            self.assertEqual(tab.get_attribute("html", "lang"), code)
        toggle.click()
        self.assertTrue(tab.is_visible(".ny-snow .embers"))
        self.assertEqual(tab.get_attribute(".winter-tab", "href"), "lapland/")
        self.assertEqual(tab.get_attribute(".hero-actions .primary", "href"), "https://app.hamsterking.games/app.html")
        self.assertEqual(tab.locator(".quick-link").count(), 3)
        for width in (320, 390, 768, 900, 1024, 1440, 1920, 2560, 3840):
            tab.set_viewport_size(dict(width=width, height=870))
            self.assertEqual(tab.evaluate("document.documentElement.scrollWidth"), width)
            if width >= 1920:
                title = tab.locator(".ny-name").bounding_box()
                self.assertLess(title["x"] + title["width"], width * .38)
            self.assertLessEqual(tab.locator(".hero-actions").bounding_box()["y"] +
                                 tab.locator(".hero-actions").bounding_box()["height"],
                                 tab.locator(".quick-panel").bounding_box()["y"])

    def test_motion_and_restoring_from_cache(self):
        tab, files = self.visit(width=1440, reduced=True)
        self.assertTrue(any(f.startswith(PORTRAIT + "hero.") for f in files))
        self.assertFalse(tab.is_visible(".ny-snow-toggle"))
        self.assertEqual(tab.evaluate("getComputedStyle(document.querySelector('.embers'),'::before').animationName"), "none")
        tab.clock.set_fixed_time(datetime.fromisoformat("2027-01-14T05:30:00Z"))
        tab.evaluate("window.dispatchEvent(new Event('pageshow'))")
        self.assertFalse(tab.is_visible(".ny-scene"))

    def test_single_tap_drawer_during_and_after_holiday(self):
        for day in ("2026-12-31", "2027-01-14"):
            for path in ("/", "/recipes/"):
                with self.subTest(day=day, path=path):
                    tab, _ = self.visit(path, day + "T12:00:00Z")
                    menu = tab.locator("[data-mobile-nav]")
                    button = tab.locator("[data-menu-toggle]")
                    self.assertFalse(menu.is_visible())
                    for action in (button.click, lambda: tab.keyboard.press("Escape")):
                        button.click()
                        self.assertTrue(menu.is_visible())
                        self.assertEqual(button.get_attribute("aria-expanded"), "true")
                        self.assertTrue(menu.locator('[data-site-nav="lapland"]').is_visible())
                        action()
                        self.assertFalse(menu.is_visible())
                        self.assertEqual(button.get_attribute("aria-expanded"), "false")

    def test_lapland_keeps_its_own_background(self):
        tab, files = self.visit("/lapland/")
        self.assertTrue(tab.is_visible(".topbar"))
        self.assertIn("lapland-night-v1.webp", files)
        self.assertFalse(any(f.startswith(PORTRAIT) for f in files))


if __name__ == "__main__":
    unittest.main()
