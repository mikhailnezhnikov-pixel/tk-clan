"""Read-only public cache check. No game client, database, token or server access."""
import argparse
import http.client
import json
import math
import re
from datetime import datetime, timedelta, timezone
import time
import urllib.request

BASE = "https://hk-api.tk-clan.ru"
API = BASE + "/api/v1/public/"
ORIGIN = "https://tk-clan.ru"
KINDS = ("influence", "power", "clans", "alliance_power", "alliance_influence", "alliance_defense")
WAR_TTL = 1800
RATINGS_TTL = 36 * 3600
MAX_BYTES = 2_000_000
PRIVATE_KEYS = {"token", "game_token", "auth_data", "authorization", "device_id",
                "source_player_id", "license_token", "access_token", "refresh_token"}


def contains_private_keys(obj):
    if isinstance(obj, dict):
        return any(k.strip().lower() in PRIVATE_KEYS or contains_private_keys(v)
                   for k, v in obj.items())
    return isinstance(obj, list) and any(map(contains_private_keys, obj))


def number(value):
    return type(value) in (float, int) and 0 <= value < math.inf


def valid_war(war):
    if not isinstance(war, dict) or not isinstance(war.get("opponent"), str) or not war["opponent"].strip():
        return False
    # The collector records our HP on defense and the opponent's HP on attack.
    for prefix in ("opponent", "our"):
        hp, maximum = war.get(prefix + "_hp"), war.get(prefix + "_hp_max")
        if number(hp) and number(maximum) and hp <= maximum and maximum > 0:
            return True
    return False


def valid_rows(rows):
    if not isinstance(rows, list) or not 1 <= len(rows) <= 100:
        return False
    previous = 0
    for row in rows:
        if not isinstance(row, dict):
            return False
        rank, name = row.get("rank"), row.get("name")
        if type(rank) is not int or not previous < rank <= 100:
            return False
        if not isinstance(name, str) or not name.strip() or not number(row.get("value")):
            return False
        previous = rank
    return True


def validate(kind, doc, now):
    if not isinstance(doc, dict) or doc.get("ok") is not True or contains_private_keys(doc):
        return False, "invalid_document"
    stamp = doc.get("updated_at")
    if type(stamp) is not int or type(doc.get("stale")) is not bool:
        return False, "missing_freshness"
    if kind == "war":
        if doc.get("active") is False:
            if stamp == 0 and not doc["stale"] and "war" in doc and doc["war"] is None:
                return True, "inactive freshness=unknown"
            return False, "invalid_inactive_war"
        if doc.get("active") is not True or not valid_war(doc.get("war")):
            return False, "invalid_active_war"
        ttl, count = WAR_TTL, 1
    else:
        if doc.get("kind") != kind or not valid_rows(doc.get("rows")):
            return False, "invalid_rows"
        ttl, count = RATINGS_TTL, len(doc["rows"])
    age = now - stamp
    if stamp <= 0 or age < 0:
        return False, "invalid_timestamp"
    if kind == "war":
        end = doc["war"].get("ends_at")
        if end is not None and (not number(end) or end <= now):
            return False, "expired_active_war"
    when = datetime.fromtimestamp(stamp, timezone(timedelta(hours=9))).isoformat()
    fresh = age <= ttl and not doc["stale"]
    return fresh, f"rows={count} updated={when} age_s={age} limit_s={ttl} stale={doc['stale']}"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(path):
    request = urllib.request.Request(API + path, headers={"Origin": ORIGIN, "Accept": "application/json"})
    with urllib.request.build_opener(NoRedirect).open(request, timeout=15) as response:
        if response.status != 200 or response.headers.get("Access-Control-Allow-Origin") != ORIGIN:
            raise ValueError("status or origin")
        data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError("oversized response")
        return json.loads(data)


def get_public(url, accept, limit=MAX_BYTES):
    # All callers below use fixed deployment URLs. Never follow a redirect with
    # a request to an unverified origin, and never write response bodies to CI.
    request = urllib.request.Request(url, headers={"Accept": accept})
    with urllib.request.build_opener(NoRedirect).open(request, timeout=15) as response:
        body = response.read(limit + 1)
        if response.status != 200 or len(body) > limit:
            raise ValueError("invalid HTTP response")
        return body.decode("utf-8")


def check_client(src):
    # Check the shipped (minified) behavior markers instead of build comments.
    def function_body(name):
        start = src.find("function " + name + "(")
        if start < 0:
            return ""
        end = src.find("function ", start+10)
        return src[start:end if end >= 0 else len(src)]

    start = function_body("startAfterNativeGameLogin")
    ensure = function_body("ensureGameAuthorization")
    sync = function_body("maybeSyncPublicCollectorAuthorization")
    create = function_body("createFreshGameAuthorization")
    return all((
        not any(m in src for m in ("PUBLIC_COLLECTOR_AUTH_PROBE_URL", "sendPublicCollectorAuthProbe",
                "buildPublicCollectorAuthProbe", "safeStorageProbeArea", "/api/v1/public-collector/auth-probe")),
        "!licenseState.publicCollectorAuthSync" in sync,
        "new XMLHttpRequest" in function_body("publicCollectorServerPost"),
        "auth-create-blocked-passive-only" in create and "/auth/create" not in create,
        "hkNativeGameLoginReady()" in start and "WAIT_NATIVE_LOGIN" in start,
        "bootstrapLateGameConnection()" not in start and "/player/me" not in start,
        bool(ensure) and "createFreshGameAuthorization(" not in ensure,
        "explore-e3-single-20260920-r9-runner" in src,
        bool(re.search(r"HK_MAP_READ_CONCURRENCY\s*=\s*[1-5]\b", src)),
        "public-server-only-20260920-r2" in src,
    ))


def check_site(read=get_public):
    def health():
        data = json.loads(read(BASE + "/health", "application/json"))
        if not isinstance(data, dict) or contains_private_keys(data) or data.get("ok") is not True:
            return False
        version = data.get("latest_version")
        if not isinstance(version, str) or not re.fullmatch(r"\d+\.\d+\.\d+", version):
            return False
        print("api_version=" + version)
        return True

    def page(section, endpoint, delay):
        src = read(ORIGIN + "/" + section + "/", "text/html")
        return (API + endpoint in src and f"setInterval(load,{delay})" in "".join(src.split())
                and (section != "ratings" or all(kind in src for kind in KINDS)))

    checks = [
        ("health", health),
        ("wars", lambda: page("wars", "clan-war", 60000)),
        ("ratings", lambda: page("ratings", "ratings?kind=", 300000)),
        ("client_guards", lambda: check_client(read(BASE + "/panel.js", "application/javascript", 5_000_000))),
    ]
    success = True
    for label, fn in checks:
        try:
            ok = fn()
        except (OSError, ValueError, RecursionError, http.client.HTTPException) as exc:
            print(label, type(exc).__name__)
            ok = False
        print(label, "PASS" if ok else "FAIL")
        success &= ok
    return 0 if success else 1


def check_all(read, clock=time.time):
    success = True
    for kind in ("war", *KINDS):
        path = "clan-war" if kind == "war" else "ratings?kind=" + kind
        try:
            doc = read(path)
            ok, detail = validate(kind, doc, int(clock()))
        except (OSError, ValueError, RecursionError, http.client.HTTPException) as exc:
            ok, detail = False, type(exc).__name__
        print(kind, "PASS" if ok else "FAIL", detail)
        success &= ok
    return 0 if success else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--live", action="store_true", help="GET and validate seven public HK snapshots")
    mode.add_argument("--site", action="store_true", help="GET site pages, health and client checks")
    args = parser.parse_args()
    raise SystemExit(check_site() if args.site else check_all(fetch))
