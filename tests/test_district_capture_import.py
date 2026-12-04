import sys,unittest,tempfile,datetime as dt
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"deploy/topking"))
from district_capture_import import parse_capture,store_live_capture,InvalidObservation

def fixture(text):
    return {"schema":"topking-hk-district-capture-v1","exportedAt":"2026-12-04T04:00:00Z","districtCapture":{"panels":[{"text":text}]}}
TEXT="""Активный
Прошлый
Тестовый город — Тестовый округ
Захват Округов в разгаре (1 декабря в 21:00 GMT+9 - 8 декабря в 21:00 GMT+9).
4д 7ч
Участники
Инфо
Клан А
8 550 590
Клан Б
2 320 465
Клан В
1 024 655
4
Клан Г
893 845
5
Клан Д
260 000
6
Клан Е
123"""
class CaptureImportTest(unittest.TestCase):
    def test_verified_layout(self):
        r=parse_capture(fixture(TEXT))
        self.assertEqual(r["identity_kind"],"display_name")
        self.assertTrue(r["district_id"].startswith("observed-name:"))
        self.assertEqual([x["points"] for x in r["ranking"]],[8550590,2320465,1024655,893845,260000])
        self.assertTrue(all(x["clan_id"] is None for x in r["ranking"]))
        self.assertIsNone(r["map_anchor"])
        self.assertEqual(r["owner_status"],"unknown")
        self.assertIsNotNone(r["ends_at"])
    def test_incomplete_not_imported(self):
        with self.assertRaises(InvalidObservation):parse_capture(fixture(TEXT.replace("5\nКлан Д\n260 000","")))
    def test_live_capture_strict_and_deduplicated(self):
        start=int(dt.datetime.fromisoformat("2026-12-04T04:00:00+00:00").timestamp())
        with tempfile.TemporaryDirectory() as tmp:
            db=Path(tmp)/"test.sqlite"
            self.assertEqual(store_live_capture(db,fixture(TEXT),now=start)["result"],"stored")
            self.assertEqual(store_live_capture(db,fixture(TEXT),now=start+1)["result"],"deduplicated")
            with self.assertRaises(InvalidObservation):store_live_capture(db,fixture(TEXT),now=start+121)
            v=fixture(TEXT);v["unexpected"]="ignored"
            with self.assertRaises(InvalidObservation):store_live_capture(db,v,now=start)
    def test_multiple_panels_rejected(self):
        d=fixture(TEXT);d["districtCapture"]["panels"].append({"text":TEXT})
        with self.assertRaises(InvalidObservation):parse_capture(d)
if __name__=="__main__":unittest.main()
