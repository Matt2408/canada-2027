"""Meet per activiteit de loopafstand vanaf de camping en de extra rijtijd. Schrijft foot, detour en offroad in data/route.json.

Stuurt alleen openbare kaartpunten naar routing.openstreetmap.de, met hooguit een aanvraag per seconde.
Gebruik: python tools/meten.py [eerste dag] [laatste dag]
"""
import json, pathlib, sys, time, urllib.request
file = pathlib.Path(__file__).resolve().parents[1] / "data/route.json"
trip = json.loads(file.read_text(encoding="utf-8"))
overrides = json.loads((file.parent / "kaart.json").read_text(encoding="utf-8"))["kaartpunten"]
locations = trip["locations"]
ACTIVITY = {"walk", "boat", "activity"}
first, last = (int(a) for a in (sys.argv[1:] + ["1", "35"])[:2]) if len(sys.argv) != 2 else (int(sys.argv[1]),) * 2
kind = lambda s: s.get("kind") or locations[s["id"]]["type"]
def point(key, car):
    place = locations[key]
    fix = overrides.get(key)
    pos = place["pos"]
    if fix and fix[:2] == pos:
        pos = fix[2:]
    return place.get("park", pos) if car else pos
def table(profile, keys):
    time.sleep(1.1)
    coords = ";".join("{1:.6f},{0:.6f}".format(*point(k, profile == "car")) for k in keys)
    url = f"https://routing.openstreetmap.de/routed-{profile}/table/v1/driving/{coords}?annotations=duration,distance"
    request = urllib.request.Request(url, headers={"User-Agent": "routekaart-controle"})
    with urllib.request.urlopen(request, timeout=30) as reply:
        return json.load(reply)
def camp(n):
    return next((s["id"] for s in trip["days"][n - 1]["stops"] if kind(s) == "camp"), None) if n else None
for day in trip["days"][first - 1:last]:
    n = day["day"]
    stops = [s for s in day["stops"] + day["other"] if kind(s) in ACTIVITY]
    a, b = camp(n - 1), camp(n)
    if not stops or not b:
        continue
    for s in stops:
        for key in ("foot", "detour", "offroad"):
            s.pop(key, None)
    if a:
        reachable = [s for s in stops if not locations[s["id"]].get("shuttle")]
        if reachable:
            car = table("car", [a, b] + [s["id"] for s in reachable])
            for i, s in enumerate(reachable, 2):
                s["detour"] = max(0, round((car["durations"][0][i] + car["durations"][i][1] - car["durations"][0][1]) / 60))
                if car["sources"][i]["distance"] > 1000:
                    s["offroad"] = round(car["sources"][i]["distance"] / 1000, 1)
    base = [s for s in stops if a == b or s.get("from")]
    if base:
        origin = a if a and any(s.get("from") == "start" for s in base) else b
        walk = table("foot", [origin] + [s["id"] for s in base])
        for i, s in enumerate(base, 1):
            km = (walk["distances"][0][i] or 0) / 1000
            if 0 < km < 60 and walk["destinations"][i]["distance"] < 1000:
                s["foot"] = round(km, 1)
    for s in stops:
        print(n, s["id"], locations[s["id"]]["name"], {k: s[k] for k in ("foot", "detour", "offroad") if k in s})
file.write_text(json.dumps(trip, ensure_ascii=False, indent=1) + ("\n" if file.read_text(encoding="utf-8").endswith("\n") else ""), encoding="utf-8")
