"""Voer lokaal uit vóór de eerste push. Controleer daarnaast de diff handmatig."""
import re, json, pathlib, subprocess, sys
root = pathlib.Path(__file__).resolve().parents[1]
def read(file):
    return json.loads((root / file).read_text(encoding="utf-8"))
route = read("data/route.json")
map_data = read("data/kaart.json")
def check(value, error):
    if not value:
        raise SystemExit(error)
def inspect(item):
    if isinstance(item, dict):
        for k, v in item.items():
            check(k.lower() not in {"checkin","checkout","start","paid","payment","booking","bookings","reservation","ref","fee","deadline","site","time","times","notes","stays","birthdate","address"}, "Privéveld in kaartgegevens")
            inspect(v)
    elif isinstance(item,list):
        for v in item:
            inspect(v)
    elif isinstance(item,str):
        check(not re.search(r"\d{4}[-/]\d{1,2}[-/]\d|\d+\s*(?:jan|feb|maa|apr|mei|jun|jul|aug|sep|okt|nov|dec)|\b\d{1,2}:\d\d\b|\d{7,}|\bCAD\b|Canada Day|\bgeboekt\b|\b(?:in|uit)checken\b",item,re.I), "Mogelijke datum, tijd of boeking gevonden")
inspect(route)
inspect(map_data)
check(set(route)=={"days","locations","stages","schema","revision","places"},"Controleer het schema")
for n,d in enumerate(route["days"],1):
    check(d["day"]==n,"Dagvolgorde klopt niet")
    for s in d["stops"]+d["other"]:
        check(s["id"] in route["locations"],"Onbekende stop")
        check(s.get("from") in {None,"night","start"},"Onbekend vertrekpunt")
        check(s.get("with") is None or s["with"] in route["locations"],"Onbekende stop bij with")
        check("offroad" not in s,f"Dag {n}: {s['id']} ligt ver van de weg. Geef de locatie een parkeerpunt")
for k,v in route["locations"].items():
    check(v.get("shuttle") in {None,True} or v["shuttle"] in route["locations"],f"Onbekende overstapplaats bij {k}")
for p in root.rglob("*"):
    if not p.is_file() or ".git" in p.parts:
        continue
    check(p.suffix.lower() not in {".xlsx",".pdf",".gpx",".csv",".zip",".env"},"Verwijder privébestanden")
    if p.suffix.lower()==".json":
        check(p.parent==root/"data" and p.name in {"route.json","kaart.json","wereld.json"},"Onverwacht JSON-bestand")
    if p.suffix.lower() in {'.js','.css','.html'}:
        check(not re.search(r"libfile_|account_id=|\d{4}-\d{2}-\d{2}|\b\d{1,2} (?:juni|juli)\b",p.read_text(encoding="utf-8"),re.I),"Mogelijke privéwaarde in website")
for source in sorted((root/"docs"/"reizen").iterdir()):
    check(not source.is_dir() or subprocess.run([sys.executable,str(root/"tools"/"reisbronnen.py"),str(source)]).returncode==0,"De reisbronnen kloppen niet")
print(len(route['days']),"dagen gecontroleerd. Beoordeel namen, adressen en vrije tekst ook handmatig.")
