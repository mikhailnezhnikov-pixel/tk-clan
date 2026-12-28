"""Check cabinet navigation without a real login or network access."""
import shutil
import unittest
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://tk-clan.ru"


class NavigationTest(unittest.TestCase):
    def test_visit_and_reopen(self):
        replies = {
            "dashboard": {"member": {"first_name": "Test"}, "script": {"version": "1.18.323"}},
            "clan-shop": {"participants": []},
            "clan-shop/history": {"items": []},
            "activity": {"players": [], "days": ["2026-12-14"], "week": "2026-12-14", "notice": ""},
            "maps": {"maps": []},
            "district-rankings": {"schema_version": 1, "districts": [], "top_king": {"districts": []}},
            "district-plan": {"schema_version": 1, "groups": [], "pending": []},
            "rewards": {"target": {}, "targets": [], "rows": [], "preview": ""},
            "site-stats": {"total_views": 42},
        }
        errors = []
        tournaments = {}

        def serve(route):
            req = route.request
            url = urlsplit(req.url)
            if url.hostname == "tk-clan.ru":
                path = (ROOT / url.path.lstrip("/")).resolve()
                if path.is_dir():
                    path = path / "index.html"
                if ROOT in path.parents and path.is_file() and path.suffix in [".js", ".css", ".html"]:
                    return route.fulfill(path=path)
            if url.hostname == "hk-api.tk-clan.ru" and url.path.startswith("/api/v1/cabinet/"):
                key = url.path.removeprefix("/api/v1/cabinet/")
                headers = {"Access-Control-Allow-Origin": SITE,
                           "Access-Control-Allow-Headers": "content-type,authorization"}
                if req.method == "OPTIONS":
                    return route.fulfill(status=204, headers=headers)
                if key == "activity" and url.query and "players" in replies["activity"] and replies["activity"]["players"]:
                    self.assertEqual(url.query, "week=2026-12-14")
                if key == "weekly-gifts" and url.query:
                    chosen = int(url.query.split("=")[-1])
                    if chosen in tournaments:
                        return route.fulfill(json=tournaments[chosen], headers=headers)
                    return route.fulfill(status=400, json={"error":"invalid_week"}, headers=headers)
                if key == "script" and req.method == "GET":
                    return route.fulfill(body="// @version      1.18.323\n", headers=headers)
                if key in replies and req.method == ("POST" if key == "site-stats" else "GET"):
                    return route.fulfill(json=replies[key], headers=headers)
                errors.append((req.method, key))
            route.abort()

        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=shutil.which("chromium") or None,
                                         headless=True, args=["--no-sandbox"])
            page = browser.new_page(viewport={"width": 390, "height": 844})
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route("**/*", serve)
            page.add_init_script("localStorage.setItem('tk_clan_cabinet_session','test')")
            # Exercise the actual polling callback without sleeping for a minute.
            page.add_init_script("""{
                const schedule=window.setTimeout.bind(window);
                window.setTimeout=(fn,ms,...args)=>{
                    if(fn?.name==='refreshGoals'&&ms===60000)window.pollGoals=fn;
                    return schedule(fn,ms,...args);
                };
            }""")
            page.goto(SITE + "/cabinet/")
            current = ROOT / "baseline/topking/HamsterKingMobile.current.user.js"
            version = current.read_text().split("@version", 1)[1].splitlines()[0].strip()
            expect(page.locator("#script-version")).to_have_text(version)
            with page.expect_download(timeout=5000) as pending:
                page.locator("#download").click()
            self.assertTrue(pending.value.path().read_bytes() == current.read_bytes())
            def open_tab(tab):
                button = page.locator(f'.cab-tabs [data-cab-tab="{tab}"]')
                if not button.is_visible():
                    page.locator("[data-cab-more]").click()
                button.click(timeout=4000)
                expect(page.locator('[data-cab-group="sections"]')).to_be_hidden()

            for tab in ("overview", "players", "clan-shop", "activity", "rewards",
                        "maps", "districts", "install", "site-stats"):
                open_tab(tab)
                panel = page.locator(f'[data-cab-panel="{tab}"]')
                expect(panel).to_be_visible()
                page.wait_for_load_state("networkidle")
                self.assertNotIn("Не удалось загрузить", panel.inner_text(), tab)
            expect(page.locator("#site-stats-total")).to_have_text("42")
            self.assertEqual(errors, [])
            page.reload()
            expect(page.locator('[data-cab-panel="site-stats"]')).to_be_visible(timeout=2200)
            expect(page.locator("#site-stats-total")).to_have_text("42")
            self.assertEqual(errors, [])
            # The weekly queue includes awards that do not come from contribution points.
            cycle = 1796731200
            next_cycle = cycle + 604800
            member = dict(points=100, goal=100, district=[100, 0], ksp=120, score=50,
                          parts=[30, 10, 10], reason=[])
            replies["weekly-gifts"] = dict(
                cycle=cycle, at=cycle, cycles=[cycle, next_cycle], ready=[cycle], priority=[],
                passed=1, rows=[dict(member, name="A", rank=1, gifts=1),
                                dict(member, name="B", rank=2, gifts=0)],
                queue=[["A", "За участие"], ["B", "Офицерский фонд"]] +
                      [["Союзники", "Другому клану"]] * 4 + [["Резерв", "Офицерский фонд"]] * 66 +
                      [["A", "Офицерский фонд"], ["A", "Из резерва"]] +
                      [["Резерв", "Офицерский фонд"]] * 10)
            # The current tournament and the week of gift delivery differ.
            replies["weekly-gifts"]["now"] = next_cycle + 86400
            tournaments[cycle] = dict(replies["weekly-gifts"], strict=False, priority=["A"])
            tournaments[next_cycle] = dict(
                replies["weekly-gifts"], cycle=next_cycle, at=next_cycle+72000, strict=True, preview=True,
                rows=[
                    dict(name="Игрок A", points=1000000, goal=1000000.1, minimum=300001, ksp=120),
                    dict(name="Игрок B", points=0, goal=500000, minimum=150000, ksp=None),
                    dict(name="Игрок C", points=1200000, goal=1000000, minimum=300000, ksp=119,
                         rank=3, parts=[60, 20, 9.92], score=89.92, gifts=0, district=[900000, 300000]),
                    dict(name="<b>Тест</b>", points=300000, goal=1000000, minimum=300000, ksp=120),
                ])
            replies["district-plan"] = {"plan": dict(schema_version=1, starts_at=next_cycle,
                ends_at=next_cycle+604800, groups=[dict(title="Москва — Тихие дворы", id="city_name_moscow_02",
                    players=[dict(nickname="[TK] Игрок B", pool_score=450000)])])}
            replies["activity"]["notice"] = "Последняя загрузка покупок за выбранную неделю — 17.12.2026 10:11 (Якутск)."
            def purchases(amount):
                return {"ksp": amount, "purchase_source": "game_api"}

            def sync_activity():
                replies["activity"]["players"] = [
                    dict(nickname=r["name"], days={"2026-12-15": purchases(r["ksp"])})
                    for r in tournaments[next_cycle]["rows"] if r.get("ksp") is not None
                ]
            sync_activity()
            open_tab("weekly-gifts")
            expect(page.locator(".wg-figures b")).to_have_text(["84", "4", "4"])
            page.locator('[data-day="6"]').click()
            expect(page.locator(".wg-list li").first).to_contain_text("За неделю — 3")
            page.locator('[data-wg="goals"]').click()
            goals = page.locator(".wg-goal")
            period = page.locator("#wg-tournament")
            expect(period).to_have_value(str(next_cycle))
            expect(page.locator("#wg-cycle")).to_be_hidden()
            expect(goals).to_have_count(4)
            expect(page.locator("#wg-state")).to_contain_text("14.12 21:00 до 21.12 21:00")
            expect(page.locator(".wg-figures b")).to_have_text(["4", "1", "2"])
            expect(page.locator("#wg-state")).to_contain_text("История покупок загружена 17.12.2026 10:11")
            expect(goals.nth(1)).to_contain_text("Осталось 1")
            expect(goals.nth(1)).to_contain_text("99%")
            expect(goals.last).to_contain_text("КСП — / 120")
            expect(goals.last).to_contain_text("План ТК · Москва — Тихие дворы")
            expect(goals.last).to_contain_text("Прогноз полной ветки")
            expect(goals.first).to_contain_text("120%")
            expect(goals.last.locator("strong b")).to_have_count(0)
            for width in (320, 390, 1280):
                page.set_viewport_size(dict(width=width, height=850))
                self.assertTrue(page.locator("#wg-body").evaluate("el=>el.scrollWidth<=el.clientWidth+1"))
            page.set_viewport_size(dict(width=390, height=844))
            page.locator("#wg-goal-search").fill("игрок c")
            expect(goals).to_have_count(1)
            expect(goals.first).to_contain_text("Ещё 1 КСП")
            expect(goals.first).to_contain_text("Порог не пройден")
            expect(goals.first).to_contain_text("№ 1")
            expect(goals.first).to_contain_text("89,92 / 100")
            goals.first.locator("summary").filter(has_text="Расчёт баллов").click()
            expect(goals.first).to_contain_text("Личная цель · 60 / 60")
            expect(goals.first).to_contain_text("Очки к лидеру · 20 / 20")
            expect(goals.first).to_contain_text("КСП · 9,92 / 20")
            page.locator("#wg-goal-search").fill("")
            page.locator("#wg-goal-filter").select_option("below")
            expect(goals).to_have_count(1)
            page.locator("#wg-goal-filter").select_option("ksp")
            expect(goals).to_have_count(1)
            page.locator("#wg-goal-filter").select_option("points")
            expect(goals).to_have_count(1)
            page.locator("#wg-goal-filter").select_option("all")
            page.locator("#wg-goal-search").fill("игрок c")
            tournaments[next_cycle]["rows"][2].update(
                rank=1, score=90, ksp=120, gifts=2, parts=[60, 20, 10])
            sync_activity()
            page.evaluate("window.pollGoals()")
            expect(goals.first).to_contain_text("№ 1")
            expect(goals.first).to_contain_text("Допущен")
            expect(goals.first).to_contain_text("24 🎁")
            tournaments[next_cycle]["rows"][1]["ksp"] = 120
            sync_activity()
            page.evaluate("window.pollGoals()")
            expect(page.locator("#wg-goal-search")).to_have_value("игрок c")
            expect(goals).to_have_count(1)
            page.locator("#wg-goal-search").fill("")
            expect(goals.last).to_contain_text("1 подарок за КСП")
            expect(goals.last).to_contain_text("≈ 1 🎁")
            tournaments[next_cycle]["rows"].extend(
                dict(name="Player " + str(i), rank=i, goal=1000, points=900,
                     minimum=300, ksp=230) for i in range(5, 50))
            sync_activity()
            page.evaluate("window.pollGoals()")
            expect(goals).to_have_count(49)
            expect(goals.filter(has_text="Player 49")).to_have_count(1)
            # Archived totals, adjacent weeks and manual entries must never
            # replace the purchases for this tournament's Monday window.
            first_player = goals.filter(has_text="Игрок A")
            player = tournaments[next_cycle]["rows"][0]
            ledger = replies["activity"]["players"][0]
            player["ksp"] = 360
            ledger["days"] = {
                "2026-12-09": purchases(90), "2026-12-13": purchases(90),
                "2026-12-14": purchases(105), "2026-12-20": purchases(75),
                "2026-12-16": {"ksp": 999, "purchase_source": "game_shop_history"},
                "2026-12-17": {"ksp": 999, "source": "manual"},
                "2026-12-21": purchases(360),
            }
            page.locator("#wg-refresh").click()
            expect(first_player).to_contain_text("КСП 180 / 120")
            expect(first_player).not_to_contain_text("360")
            expect(first_player).to_contain_text("За вклад ≈ —")
            expect(page.locator(".wg-place")).to_have_count(0)
            expect(first_player).to_contain_text("По дням · 180 КСП")
            expect(first_player).to_contain_text("14.12 с 21:00 · 105 КСП")
            expect(first_player).to_contain_text("20.12 с 21:00 · 75 КСП")
            # An identical suspect aggregate from both old endpoints is not confirmation.
            ledger["days"]["2026-12-14"]["ksp"] = 285
            page.locator("#wg-refresh").click()
            expect(first_player).to_contain_text("360 КСП до сверки")
            expect(first_player).not_to_contain_text("Допущен")
            expect(first_player).not_to_contain_text("КСП 335")
            ledger["days"]["2026-12-14"]["ksp"] = 105
            replies["activity"]["week"] = "2026-12-07"
            page.locator("#wg-refresh").click()
            expect(first_player).to_contain_text("КСП — / 120")
            expect(page.locator("#wg-state")).to_contain_text("Не удалось сверить")
            replies["activity"]["week"] = "2026-12-14"
            player["ksp"] = 180
            page.locator("#wg-refresh").click()
            expect(page.locator(".wg-place")).to_have_count(49)
            expect(first_player).to_contain_text("КСП 180 / 120")
            # A member who left during the week may have a verified tournament
            # total but no row at all in the most recent activity roster.
            report = tournaments[next_cycle]
            report.update(award_rules=2, ksp_dedup=2, uncertain=0,
                          ksp_window=[next_cycle-86400, next_cycle+6*86400])
            activity = replies["activity"]["players"]
            missing = activity.pop(0)
            self.assertEqual(missing["nickname"], player["name"])
            page.locator("#wg-refresh").click()
            expect(first_player).to_contain_text("КСП взяты из отчёта за неделю")
            expect(first_player).to_contain_text("КСП 180 / 120")
            expect(page.locator(".wg-place")).to_have_count(49)
            report["uncertain"] = 1
            page.locator("#wg-refresh").click()
            expect(first_player).to_contain_text("КСП — / 120")
            expect(page.locator(".wg-place")).to_have_count(0)
            report["uncertain"] = 0
            activity.insert(0, dict(nickname=player["name"], days={"2026-12-15": purchases(60)}))
            page.locator("#wg-refresh").click()
            expect(first_player).to_contain_text("КСП 60 / 120")
            expect(page.locator(".wg-place")).to_have_count(0)
            activity.insert(0, missing)
            page.locator("#wg-refresh").click()
            expect(first_player).to_contain_text("КСП — / 120")
            expect(page.locator(".wg-place")).to_have_count(0)
            del activity[1]
            page.locator("#wg-refresh").click()
            expect(page.locator(".wg-place")).to_have_count(49)
            period.select_option(str(cycle))
            expect(goals).to_have_count(2)
            expect(page.locator("#wg-body")).to_contain_text("не применялись")
            expect(page.locator(".wg-threshold")).to_have_count(0)
            page.locator("#wg-refresh").click()
            expect(period).to_have_value(str(cycle))
            expect(goals).to_have_count(2)
            page.locator('[data-wg="days"]').click()
            expect(page.locator("#wg-cycle")).to_have_value(str(cycle))
            expect(page.locator('[data-day="6"]')).to_have_attribute("aria-pressed","true")
            page.locator('[data-wg="scores"]').click()
            expect(page.locator("#wg-members").first).to_contain_text("за 9–15.12")
            page.locator("#wg-live").click()
            expect(period).to_have_value(str(next_cycle))
            expect(first_player).to_contain_text("КСП 180 / 120")
            page.locator('[data-wg="scores"]').click()
            gifts = page.locator("#wg-members summary .wg-tag b")
            expect(gifts).to_have_text(["3 🎁", "1 🎁"])
            page.locator("#wg-members summary").first.click()
            self.assertEqual(page.locator("#wg-members p").first.inner_text().count("22.12"), 2)
            page.locator("#wg-filter").select_option("zero")
            expect(gifts).to_have_count(0)
            replies["weekly-gifts"].update(
                cycle=next_cycle, preview=True,
                queue=[["A", "За участие"], ["Резерв", "Офицерский фонд"],
                       ["Не распределено", "Нет допущенных"], ["Союзники", "Другому клану"]])
            full_ranking = tournaments[next_cycle]
            tournaments[next_cycle] = replies["weekly-gifts"]
            page.locator("#wg-cycle").select_option(str(next_cycle))
            expect(gifts).to_have_text(["1 🎁", "0 🎁"])
            expect(page.locator(".wg-figures b")).to_have_text(["4", "1", "1"])
            expect(page.locator("#wg-body")).to_contain_text("В резерве — 1 · Без назначения — 1")
            self.assertEqual(errors, [])
            # Current roster has a new member with no district observation yet.
            tournaments[next_cycle] = full_ranking
            roster = [dict(nickname=r["name"]) for r in tournaments[next_cycle]["rows"]]
            replies["dashboard"]["clan"] = dict(snapshot=dict(
                captured_at=next_cycle+79000, participants_count=len(roster), overall=roster))
            newcomer = tournaments[next_cycle]["rows"].pop()
            page.goto(SITE + "/cabinet/?tab=weekly-gifts&view=goals")
            expect(goals).to_have_count(49)
            expect(page.locator("#wg-body")).to_contain_text("В рейтинге 48 из 49")
            expect(goals.last).to_contain_text("Место ещё не определено")
            expect(goals.last).to_contain_text("КСП 230 / 120")
            tournaments[next_cycle]["rows"].append(newcomer)
            sync_activity()
            page.evaluate("window.pollGoals()")
            expect(goals.last).to_contain_text("№ 49")
            expect(goals.filter(has_text="Player 49")).to_have_count(1)
            expect(goals).to_have_count(49)
            period.select_option(str(cycle))
            expect(goals).to_have_count(2)
            tournaments[next_cycle] = tournaments[cycle]
            page.goto(SITE + "/cabinet/?tab=weekly-gifts&view=goals")
            expect(page.locator("#wg-state")).to_contain_text("Не удалось загрузить цели")
            expect(goals).to_have_count(0)
            del tournaments[next_cycle]
            page.goto(SITE + "/cabinet/?tab=weekly-gifts&view=goals")
            expect(page.locator("#wg-state")).to_contain_text("ещё нет данных")
            expect(goals).to_have_count(0)
            expect(period).to_have_value(str(next_cycle))
            self.assertEqual(errors, [])
            browser.close()
