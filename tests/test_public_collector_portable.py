"""Offline concurrency and rollback fixtures, runnable on Windows and Linux."""
import contextlib
import json
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

MODULES = Path(__file__).resolve().parents[1] / "deploy/topking"
sys.path.insert(0, str(MODULES))
import public_collector as collector


class PortableCollectorTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.db = root / "snapshot #1.db"
        self.lock = root / "collector.lock"
        self.status = root / "status.json"
        patches = (
            patch.multiple(collector, DB_PATH=str(self.db), LOCK_PATH=self.lock,
                           STATUS_PATH=str(self.status), ACTIVITY_LEASE_FILE=str(root / "lease")),
            patch.object(collector, "ensure_game_token", return_value=True),
            patch.object(collector, "game_json", side_effect=AssertionError("network forbidden")),
            patch.object(collector, "_direct_json", side_effect=AssertionError("network forbidden")),
            patch.object(collector, "log"),
        )
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            db.executescript("""
                CREATE TABLE public_clan_war_snapshot(singleton INTEGER PRIMARY KEY,
                    snapshot_json TEXT, source_player_id TEXT, updated_at INTEGER);
                CREATE TABLE public_rating_snapshots(kind TEXT, rank INTEGER, name TEXT,
                    value REAL, source_player_id TEXT, updated_at INTEGER, PRIMARY KEY(kind,rank));
                INSERT INTO public_clan_war_snapshot VALUES(1,'{}','server-collector',123);
                INSERT INTO public_rating_snapshots VALUES('power',1,'old',2,'server-collector',123);
            """)
        self.before = self.snapshot()
        self.war = dict(status="active", opponent="Synthetic", our_hp=2, our_hp_max=4)
        self.ratings = {k: [dict(rank=1, name="Synthetic", value=10)] for k in collector.RATING_KINDS}

    def snapshot(self):
        with contextlib.closing(sqlite3.connect(self.db.as_uri()+"?mode=ro", uri=True)) as db:
            return (db.execute("SELECT * FROM public_clan_war_snapshot").fetchall(),
                    db.execute("SELECT * FROM public_rating_snapshots ORDER BY kind, rank").fetchall())

    def test_interprocess_exclusion_and_release(self):
        child = """import sys
sys.path.insert(0, sys.argv[1])
from public_collector import collector_lock
with collector_lock(sys.argv[2]) as acquired:
    print(int(acquired))
"""
        def attempt():
            return subprocess.check_output(
                [sys.executable, "-IB", "-c", child, str(MODULES), str(self.lock)],
                text=True, timeout=10).strip()
        with collector.collector_lock(self.lock) as held:
            self.assertTrue(held)
            self.assertEqual(attempt(), "0")
            with patch.object(sys, "argv", ["fixture", "war"]):
                self.assertEqual(collector.main(), 0)
            collector.ensure_game_token.assert_not_called()
            self.assertFalse(self.status.exists())
        self.assertEqual(attempt(), "1")

    def test_windows_lock_calls(self):
        # Exercise the branch on Linux without changing os.name for pathlib.
        crt = Mock(LK_NBLCK=2)
        with patch.object(collector, "msvcrt", crt, create=True), patch.object(collector, "os") as platform:
            platform.name = "nt"
            with collector.collector_lock(self.lock) as held:
                self.assertTrue(held)
                self.assertEqual(crt.locking.call_args.args[1:], (crt.LK_NBLCK, 1))
            crt.locking.side_effect = PermissionError(13, "fixture contention")
            with collector.collector_lock(self.lock) as held:
                self.assertFalse(held)
            crt.locking.side_effect = OSError(5, "fixture disk error")
            with self.assertRaises(OSError), collector.collector_lock(self.lock):
                self.fail("unexpected lock success")

    def test_invalid_war_preserves_previous_row(self):
        for war in ({}, dict(self.war, our_hp=8)):
            with self.assertRaises(ValueError):
                collector.store_snapshot(True, war, {})
            self.assertEqual(self.snapshot(), self.before)

    def test_failed_write_rolls_back_both_tables(self):
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            db.execute("""CREATE TRIGGER reject_batch BEFORE INSERT ON public_rating_snapshots
                BEGIN SELECT RAISE(ABORT, 'fixture'); END""")
        with self.assertRaises(sqlite3.IntegrityError):
            collector.store_snapshot(True, self.war, self.ratings, require_complete=True)
        self.assertEqual(self.snapshot(), self.before)

    def test_failure_does_not_create_new_db(self):
        missing = str(self.db.with_name("missing.db"))
        with patch.object(collector, "DB_PATH", missing), self.assertRaises(sqlite3.OperationalError):
            collector.store_snapshot(True, self.war, {})
        self.assertFalse(Path(missing).exists())

    def test_unavailable_war_preserves_old_snapshot(self):
        with patch.object(collector, "active_war", side_effect=TimeoutError()):
            self.assertEqual(collector._run_locked("war"), 0)
        self.assertEqual(json.loads(self.status.read_text())["state"], "deferred")
        self.assertEqual(self.snapshot(), self.before)

    def test_partial_or_invalid_batch_is_not_published(self):
        partial = self.ratings.copy()
        del partial["clans"]
        for batch in (partial, dict(self.ratings, power=[dict(rank=1,name="X",value=float("nan"))])):
            with patch.object(collector, "active_war", return_value=(True, self.war)), \
                 patch.object(collector, "ratings_snapshot", return_value=batch):
                self.assertEqual(collector._run_locked("all"), 1)
            self.assertEqual(self.snapshot(), self.before)

    def test_failed_alliance_lookup_keeps_old_data(self):
        def read(path, *args, **kwargs):
            if path == "/leaderboard":
                return {"rows": [{"id": "1", "rank": 1, "name": "Synthetic", "value": 4}]}
            raise TimeoutError("fixture")
        collector.game_json.side_effect = read
        with patch.object(collector, "all_alliances", return_value=[
            dict(id="1", name="Synthetic", power=1, defense=2, influence=3)
        ]):
            self.assertEqual(collector._run_locked("ratings"), 1)
        self.assertTrue(any(c.args[0].startswith("/alliance/members") for c in collector.game_json.call_args_list))
        self.assertEqual(self.snapshot(), self.before)

    def test_complete_batch(self):
        saved, state = collector.store_snapshot(True, self.war, self.ratings, require_complete=True)
        self.assertEqual(set(saved), collector.RATING_KINDS)
        self.assertEqual(state, "active")
        self.assertEqual(len(self.snapshot()[1]), 6)


if __name__ == "__main__":
    unittest.main()
