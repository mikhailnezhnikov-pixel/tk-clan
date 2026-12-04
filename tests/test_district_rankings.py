import importlib.util
import tempfile
import unittest
from pathlib import Path

spec=importlib.util.spec_from_file_location("district_rankings",Path(__file__).parents[1]/"deploy/topking/district_rankings.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

def fixture(t=1000, *, complete=True, op="test-op", ranking=None, district="test-district"):
    return {"schema_version":1,"captured_at":t,"district_id":district,"city":"Тестовый город","name":"Тестовый округ",
        "owner_status":"unowned","owner":None,"difficulty":"Лёгкая+","stages_total":11,"stages_completed":0,
        "operation_id":op,"ends_at":5000,"ranking_complete":complete,
        "ranking":ranking if ranking is not None else [{"rank":i,"clan_id":f"fixture-{i}","name":f"Клан {i}","points":100-i,"progress":None} for i in range(1,6)]}

class DistrictTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.db=Path(self.tmp.name)/"test.sqlite"
    def tearDown(self):self.tmp.cleanup()
    def insert(self,row):return m.ingest(self.db,row,now=2000)
    def get(self):return m.snapshot(self.db,now=2000)["districts"][0]
    def test_empty_no_db_creation(self):
        self.assertEqual(m.snapshot(self.db)["districts"],[]);self.assertFalse(self.db.exists())
    def test_top5_order_and_zero(self):
        self.insert(fixture());v=self.get()
        self.assertEqual([r["rank"] for r in v["ranking"]],[1,2,3,4,5])
        self.assertEqual(v["stages_completed"],0);self.assertEqual(v["owner_status"],"unowned")
    def test_dedup_and_stale(self):
        self.assertEqual(self.insert(fixture()),"stored")
        self.assertEqual(self.insert(fixture(1100)),"deduplicated")
        self.assertEqual(self.insert(fixture(1050)),"stale")
        self.assertEqual(self.get()["captured_at"],1100)
    def test_partial_does_not_replace_complete(self):
        self.insert(fixture())
        self.insert(fixture(1100,complete=False,ranking=[]))
        v=self.get();self.assertTrue(v["newer_partial"]);self.assertEqual(len(v["ranking"]),5)
        self.assertEqual(v["latest_observation_at"],1100);self.assertEqual(v["captured_at"],1000)
    def test_deltas_and_operation_boundary(self):
        self.insert(fixture())
        rows=fixture()["ranking"]
        rows[0]["rank"],rows[1]["rank"]=2,1;rows[1]["points"]=125
        self.insert(fixture(1200,ranking=rows))
        self.assertEqual(self.get()["ranking"][0]["rank_change"],1)
        self.assertEqual(self.get()["ranking"][0]["points_change"],27)
        self.insert(fixture(1300,op="another",ranking=rows))
        self.assertIsNone(self.get()["ranking"][0]["rank_change"])
    def test_unknown_and_empty(self):
        v=fixture(ranking=[]);v.update(owner_status="unknown",stages_completed=None)
        self.insert(v);self.assertEqual(self.get()["ranking"],[]);self.assertIsNone(self.get()["stages_completed"])
    def test_invalid_rows_and_conflict(self):
        self.insert(fixture())
        v=fixture();v["name"]="Conflict"
        with self.assertRaises(m.InvalidObservation):self.insert(v)
        for v in [fixture(ranking=[{"rank":2,"clan_id":"a","name":"A","points":0}]),fixture()]:
            if len(v["ranking"])==5:v["ranking"][1]["clan_id"]=v["ranking"][0]["clan_id"]
            with self.assertRaises(m.InvalidObservation):self.insert(v)
        v=fixture();v["ranking"][0]["points"]=True
        with self.assertRaises(m.InvalidObservation):self.insert(v)
    def test_unknown_extra_field_rejected(self):
        v=fixture();v["unexpected"]="not data"
        with self.assertRaises(m.InvalidObservation):self.insert(v)
    def test_map_anchor_requires_explicit_coordinate_space(self):
        v=fixture();v["map_anchor"]={"map_id":"fixture-map","coordinate_space":"fixture-world","x":12.25,"y":0}
        self.insert(v);self.assertEqual(self.get()["map_anchor"],v["map_anchor"])
        for anchor in [{"map_id":"x","x":1,"y":2},{"map_id":"x","coordinate_space":"y","x":float("nan"),"y":2},{"map_id":"x","coordinate_space":"y","x":True,"y":2}]:
            v=fixture(1200);v["map_anchor"]=anchor
            with self.assertRaises(m.InvalidObservation):self.insert(v)
    def test_provisional_observation_does_not_invent_identity_or_map(self):
        v=fixture();v.pop("district_id");v["identity_kind"]="display_name"
        for r in v["ranking"]:r["clan_id"]=None;r["identity_kind"]="display_name"
        self.insert(v);x=self.get()
        self.assertTrue(x["district_id"].startswith("observed-name:"));self.assertIsNone(x["map_anchor"])
        self.assertTrue(all(r["clan_id"] is None for r in x["ranking"]))
        v["captured_at"]=1200;v["ranking"][0]["points"]=123;self.insert(v)
        self.assertIsNone(self.get()["ranking"][0]["points_change"])
        v["captured_at"]=1300;v["map_anchor"]={"map_id":"m","coordinate_space":"x","x":1,"y":2}
        with self.assertRaises(m.InvalidObservation):self.insert(v)
    def test_multiple_districts(self):
        self.insert(fixture());self.insert(fixture(district="different"))
        self.assertEqual(len(m.snapshot(self.db)["districts"]),2)
if __name__=="__main__":unittest.main()
