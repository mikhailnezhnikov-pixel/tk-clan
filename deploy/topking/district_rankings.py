"""Validated district TOP-5 observations. No game requests or credentials.

Server-side TRUSTED importer only; the public endpoint should call snapshot().
Store separately from the HK license database.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from typing import Any

SCHEMA_VERSION = 1


class InvalidObservation(ValueError):
    pass


def _object(value: Any, name: str, allowed: set[str]) -> dict:
    if not isinstance(value, dict) or set(value) - allowed:
        raise InvalidObservation(f"{name}: invalid object or unexpected field")
    return value


def _text(value: Any, name: str, *, optional: bool = False, limit: int = 180) -> str | None:
    if value is None and optional:
        return None
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        raise InvalidObservation(f"{name}: invalid text")
    return value.strip()


def _number(value: Any, name: str, *, optional: bool = False, maximum: int = 2**53-1) -> int | None:
    if value is None and optional:
        return None
    if type(value) is not int or not 0 <= value <= maximum:
        raise InvalidObservation(f"{name}: invalid integer")
    return value


def _clan(value: Any, name: str) -> dict:
    v = _object(value, name, {"clan_id", "name", "identity_kind"})
    kind = v.get("identity_kind", "canonical")
    if kind not in ("canonical", "display_name"):
        raise InvalidObservation("unknown clan identity kind")
    clan_id = v.get("clan_id")
    if kind == "display_name":
        if clan_id is not None:
            raise InvalidObservation("display-name identity must not claim a game ID")
    else:
        clan_id = _text(clan_id, name + ".clan_id", limit=128)
    return {"clan_id": clan_id, "identity_kind": kind,
            "name": _text(v.get("name"), name + ".name")}


def validate(raw: Any, *, now: int | None = None) -> dict:
    v = _object(raw, "observation", {
        "schema_version", "captured_at", "district_id", "identity_kind", "city", "name",
        "owner_status", "owner", "difficulty", "stages_total", "stages_completed",
        "operation_id", "ends_at", "ranking_complete", "ranking", "map_anchor",
    })
    if type(v.get("schema_version")) is not int or v["schema_version"] != SCHEMA_VERSION:
        raise InvalidObservation("unsupported schema_version")
    captured = _number(v.get("captured_at"), "captured_at")
    if captured < 1 or captured > (int(time.time()) if now is None else now) + 300:
        raise InvalidObservation("invalid observation time")
    city = _text(v.get("city"), "city")
    district_name = _text(v.get("name"), "district name")
    identity_kind = v.get("identity_kind", "canonical")
    if identity_kind == "display_name":
        # Internal observation key, explicitly NOT a game district ID.
        name_key = hashlib.sha256(json.dumps([city, district_name], ensure_ascii=False).encode()).hexdigest()
        district_id = "observed-name:" + name_key
        if v.get("district_id") not in (None, district_id):
            raise InvalidObservation("display-name district must not claim a game ID")
        if v.get("map_anchor") is not None:
            raise InvalidObservation("unverified district cannot be placed on map")
    elif identity_kind == "canonical":
        district_id = _text(v.get("district_id"), "district_id", limit=128)
        if district_id.startswith("observed-name:"):
            raise InvalidObservation("reserved provisional key")
    else:
        raise InvalidObservation("unknown district identity kind")
    owner_status = v.get("owner_status")
    if owner_status not in ("owned", "unowned", "unknown"):
        raise InvalidObservation("invalid owner status")
    owner = _clan(v.get("owner"), "owner") if owner_status == "owned" else None
    if owner_status != "owned" and v.get("owner") is not None:
        raise InvalidObservation("owner contradicts owner status")
    total = _number(v.get("stages_total"), "stages_total", optional=True, maximum=10000)
    completed = _number(v.get("stages_completed"), "stages_completed", optional=True, maximum=10000)
    if total is not None and completed is not None and completed > total:
        raise InvalidObservation("completed stages exceed total")
    anchor = None
    if v.get("map_anchor") is not None:
        a = _object(v["map_anchor"], "map_anchor", {"map_id", "coordinate_space", "x", "y"})
        def coordinate(key):
            value = a.get(key)
            if type(value) not in (int, float) or abs(value) > 10**9 or not math.isfinite(value):
                raise InvalidObservation("map_anchor: invalid coordinate")
            return value
        anchor = {"map_id": _text(a.get("map_id"), "map_anchor.map_id", limit=128),
                  "coordinate_space": _text(a.get("coordinate_space"), "map_anchor.coordinate_space", limit=128),
                  "x": coordinate("x"), "y": coordinate("y")}
    complete = v.get("ranking_complete")
    if type(complete) is not bool:
        raise InvalidObservation("ranking_complete must be boolean")
    rows = v.get("ranking")
    if not isinstance(rows, list) or len(rows) > 5:
        raise InvalidObservation("ranking must contain at most 5 rows")
    result = []
    ranks, ids = set(), set()
    for row in rows:
        r = _object(row, "rank", {"rank", "clan_id", "name", "points", "progress", "identity_kind"})
        rank = _number(r.get("rank"), "rank", maximum=5)
        clan = _clan({"clan_id": r.get("clan_id"), "name": r.get("name"), "identity_kind": r.get("identity_kind", "canonical")}, "clan")
        identity = (clan["identity_kind"], clan["clan_id"] if clan["clan_id"] is not None else clan["name"])
        if rank == 0 or rank in ranks or identity in ids:
            raise InvalidObservation("duplicate/invalid rank or clan")
        ranks.add(rank)
        ids.add(identity)
        result.append({"rank": rank, **clan,
                       "points": _number(r.get("points"), "points", optional=True),
                       "progress": _text(r.get("progress"), "progress", optional=True)})
    result.sort(key=lambda x: x["rank"])
    if complete and [r["rank"] for r in result] != list(range(1, len(result) + 1)):
        raise InvalidObservation("complete TOP-5 must start at rank 1 without gaps")
    return {
        "schema_version": SCHEMA_VERSION, "captured_at": captured,
        "district_id": district_id, "identity_kind": identity_kind,
        "city": city, "name": district_name,
        "owner_status": owner_status, "owner": owner,
        "difficulty": _text(v.get("difficulty"), "difficulty", optional=True),
        "stages_total": total, "stages_completed": completed,
        "operation_id": _text(v.get("operation_id"), "operation_id", optional=True, limit=128),
        "ends_at": _number(v.get("ends_at"), "ends_at", optional=True),
        "ranking_complete": complete, "ranking": result, "map_anchor": anchor,
    }


def _encoded(v: dict) -> str:
    return json.dumps(v, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def _digest(v: dict) -> str:
    return hashlib.sha256(_encoded({k: x for k, x in v.items() if k != "captured_at"}).encode()).hexdigest()


def _connect(path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(path, timeout=5)
    conn.row_factory = sqlite3.Row
    conn.execute("""CREATE TABLE IF NOT EXISTS district_observations (
        district_id TEXT NOT NULL, first_seen INTEGER NOT NULL,
        last_seen INTEGER NOT NULL, digest TEXT NOT NULL, complete INTEGER NOT NULL,
        payload TEXT NOT NULL, PRIMARY KEY(district_id, first_seen)
    )""")
    conn.execute("CREATE INDEX IF NOT EXISTS district_observations_latest ON district_observations(district_id, complete, first_seen DESC)")
    return conn


def ingest(path: Path, raw: Any, *, now: int | None = None) -> str:
    v = validate(raw, now=now)
    digest = _digest(v)
    with closing(_connect(path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        latest = db.execute("SELECT * FROM district_observations WHERE district_id=? ORDER BY first_seen DESC LIMIT 1",
                            (v["district_id"],)).fetchone()
        if latest:
            if v["captured_at"] < latest["last_seen"]:
                return "stale"
            if v["captured_at"] == latest["last_seen"] and digest != latest["digest"]:
                raise InvalidObservation("conflicting observations at the same timestamp")
            if digest == latest["digest"]:
                db.execute("UPDATE district_observations SET last_seen=? WHERE district_id=? AND first_seen=?",
                           (v["captured_at"], v["district_id"], latest["first_seen"]))
                return "deduplicated"
        db.execute("INSERT INTO district_observations VALUES(?,?,?,?,?,?)",
                   (v["district_id"], v["captured_at"], v["captured_at"], digest, int(v["ranking_complete"]), _encoded(v)))
    return "stored"


def _materialize(row: sqlite3.Row) -> dict:
    value = json.loads(row["payload"])
    value["first_seen"] = row["first_seen"]
    value["captured_at"] = row["last_seen"]
    return value


def snapshot(path: Path, *, now: int | None = None) -> dict:
    """Public read snapshot. Return no private IDs beyond canonical district/clan IDs."""
    result = {"schema_version": SCHEMA_VERSION, "generated_at": int(time.time()) if now is None else now, "districts": []}
    if not path.is_file():
        return result
    # Read-only: do not create/modify a missing or existing database on public GET.
    with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro", uri=True, timeout=5)) as db:
        db.row_factory = sqlite3.Row
        for ident in db.execute("SELECT DISTINCT district_id FROM district_observations ORDER BY district_id"):
            district_id = ident[0]
            latest = db.execute("SELECT * FROM district_observations WHERE district_id=? ORDER BY first_seen DESC LIMIT 1", (district_id,)).fetchone()
            full = db.execute("SELECT * FROM district_observations WHERE district_id=? AND complete=1 ORDER BY first_seen DESC LIMIT 1", (district_id,)).fetchone()
            chosen = full or latest
            value = _materialize(chosen)
            value["latest_observation_at"] = latest["last_seen"]
            value["newer_partial"] = bool(full and latest["first_seen"] > full["first_seen"])
            previous = db.execute(
                "SELECT * FROM district_observations WHERE district_id=? AND complete=1 AND first_seen<? ORDER BY first_seen DESC LIMIT 1",
                (district_id, chosen["first_seen"])).fetchone() if full else None
            old = _materialize(previous) if previous else None
            comparable = bool(old and value["operation_id"] and value["operation_id"] == old["operation_id"])
            previous_rows = {r["clan_id"]: r for r in old["ranking"] if r.get("clan_id") is not None and r.get("identity_kind", "canonical")=="canonical"} if comparable else {}
            for row in value["ranking"]:
                prev = previous_rows.get(row["clan_id"]) if row.get("identity_kind", "canonical")=="canonical" else None
                row["rank_change"] = prev["rank"] - row["rank"] if prev else None
                row["points_change"] = row["points"] - prev["points"] if prev and row["points"] is not None and prev["points"] is not None else None
            value["comparison_at"] = old["captured_at"] if comparable else None
            result["districts"].append(value)
    result["districts"].sort(key=lambda d: (d["city"].casefold(), d["name"].casefold(), d["district_id"]))
    return result


def main() -> None:
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", required=True, type=Path)
    command = parser.add_subparsers(dest="command", required=True)
    import_cmd = command.add_parser("ingest")
    import_cmd.add_argument("json_file", type=Path)
    command.add_parser("snapshot")
    args = parser.parse_args()
    if args.command == "ingest":
        raw = json.loads(args.json_file.read_text())
        args.db.parent.mkdir(parents=True, exist_ok=True)
        print(ingest(args.db, raw))
    else:
        print(json.dumps(snapshot(args.db), ensure_ascii=False))


if __name__ == "__main__":
    main()
