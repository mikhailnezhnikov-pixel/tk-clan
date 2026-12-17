import contextlib
import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "deploy/topking"))
import check_public_snapshot as api

NOW = 1_797_300_000


def rating(kind="power", stamp=NOW):
    return dict(ok=True, kind=kind, stale=False, updated_at=stamp,
                rows=[dict(rank=1, name="Synthetic", value=0)])


def war(stamp=NOW):
    return dict(ok=True, active=True, stale=False, updated_at=stamp,
                war=dict(opponent="Synthetic", opponent_hp=1, opponent_hp_max=5))


class PublicSnapshotTest(unittest.TestCase):
    def test_age_and_flags(self):
        for kind, factory, ttl in (("war", war, 1800), ("power", rating, 129600)):
            for age, expected in ((-1, False), (0, True), (ttl, True), (ttl+1, False)):
                with self.subTest(kind=kind, age=age):
                    self.assertEqual(api.validate(kind, factory(stamp=NOW-age), NOW)[0], expected)
            self.assertFalse(api.validate(kind, dict(factory(), stale=True), NOW)[0])
            self.assertFalse(api.validate(kind, dict(factory(), updated_at=0), NOW)[0])
            self.assertFalse(api.validate(kind, dict(factory(), stale=None), NOW)[0])

    def test_defense_and_empty(self):
        d = war()
        d["war"] = dict(opponent="Synthetic", our_hp=0, our_hp_max=5)
        self.assertTrue(api.validate("war", d, NOW)[0])
        d["war"]["our_hp"] = 6
        self.assertFalse(api.validate("war", d, NOW)[0])
        empty = dict(active=False, ok=True, stale=False, updated_at=0, war=None)
        self.assertTrue(api.validate("war", empty, NOW)[0])
        self.assertFalse(api.validate("war", dict(empty, updated_at=NOW), NOW)[0])

    def test_expired_active_war(self):
        doc = war()
        for end in (NOW, NOW-1, "unknown"):
            doc["war"]["ends_at"] = end
            self.assertFalse(api.validate("war", doc, NOW)[0])

    def test_site_bindings_and_health(self):
        import json
        root = Path(__file__).resolve().parents[1]
        pages = {
            api.BASE + "/health": json.dumps({"ok": True, "latest_version": "1.18.336"}),
            api.BASE + "/panel.js": (root / "baseline/topking/HamsterKingMobile.current.user.js").read_text(encoding="utf-8"),
        }
        for area in ("wars", "ratings"):
            pages[api.ORIGIN + "/" + area + "/"] = (root / area / "index.html").read_text(encoding="utf-8")

        def check():
            with contextlib.redirect_stdout(io.StringIO()):
                return api.check_site(lambda url, *args: pages[url])

        self.assertEqual(check(), 0)
        for url in pages:
            with patch.dict(pages, {url: "{}"}):
                self.assertEqual(check(), 1)

    def test_rows(self):
        one = rating()["rows"][0]
        for rows in ([], [one, one], [dict(one, rank=2), one], [dict(one, value=float("nan"))],
                     [dict(one, rank=True)], [dict(one, value=-1)], [dict(one, name="")],
                     [dict(one, source_player_id="private")]):
            self.assertFalse(api.validate("power", dict(rating(), rows=rows), NOW)[0])
        self.assertFalse(api.validate("power", rating("influence"), NOW)[0])

    def test_all_endpoints_and_old_snapshot(self):
        for stale in (False, True):
            seen = []
            def read(path):
                seen.append(path)
                if path == "clan-war":
                    return war(1797176002 if stale else NOW)
                d = rating(path.split("=")[1], 1797080587 if stale else NOW)
                d["rows"] = [dict(rank=i, name="Synthetic", value=i) for i in range(1,101)]
                return d
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(api.check_all(read, lambda: NOW), int(stale))
            self.assertEqual(len(set(seen)), 7)
            self.assertNotIn("Synthetic", out.getvalue())
            self.assertEqual(out.getvalue().count("FAIL"), 7 if stale else 0)

    @patch.object(api.urllib.request, "build_opener")
    def test_transport(self, opener):
        response = opener.return_value.open.return_value.__enter__.return_value
        response.read.return_value = b'{}'
        for status, origin in ((200, "wrong"), (500, api.ORIGIN), (200, api.ORIGIN)):
            response.status = status
            response.headers = {"Access-Control-Allow-Origin": origin}
            if status == 200 and origin == api.ORIGIN:
                self.assertEqual(api.fetch("clan-war"), {})
            else:
                with self.assertRaises(ValueError):
                    api.fetch("clan-war")
        request = opener.return_value.open.call_args.args[0]
        self.assertEqual(request.get_method(), "GET")
        self.assertEqual(request.full_url, "https://hk-api.tk-clan.ru/api/v1/public/clan-war")
        self.assertEqual(set(request.headers), {"Origin", "Accept"})


if __name__ == "__main__":
    unittest.main()
