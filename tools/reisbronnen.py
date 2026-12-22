"""Controleer openbare reistabellen en geef desgewenst JSON op stdout."""
import argparse
import json
from pathlib import Path
import re

TABLES = {
    "BOEKINGSPLAN": {
        "verblijven": "stop dag locatie beheer controle alternatieven",
        "acties": "id dag onderwerp controle",
    },
    "CAMPINGKEUZES": {"kandidaten": "stop plek pluspunt controle"},
    "REISGIDS": {
        "dagen": "dag gebied voorstel",
        "activiteiten": "bron dag titel type km minuten hulpmiddel kenmerk advies pos zoek waarom aandachtspunt",
    },
}
# Uitleg en foto's bij de activiteiten. Een reis mag ook zonder.
EXTRA = {
    "INFO": {"info": "bron zien keuze kosten omweg lopen links"},
    "FOTOS": {"fotos": "bron bestand maker licentie"},
}
COSTS = {"Gratis", "Parkpas", "Entree"}
LINK = re.compile(r"https://[a-z0-9.-]+[.][a-z]{2,}(?:/[^\s|<>\"']*)?")
PHOTO = re.compile(r"[0-9a-f]/[0-9a-f]{2}/[^/\s|<>\"']+[.](?:jpe?g|png)", re.I)
OPTIONAL = {"omweg", "lopen", "links", "km", "minuten", "hulpmiddel", "kenmerk", "advies", "pos", "zoek", "waarom", "aandachtspunt", "alternatieven"}
# De filters en Snel kiezen in js/planner.js gebruiken precies deze woorden.
MARKS = {"Wow", "Hidden gem", "Voor kinderen", "Regen"}
ADVICE = {"Must do", "Aanrader", "Optioneel", "Overslaan"}
SENSITIVE = re.compile(
    r"@|https?://|\d{7}|\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}|\b\d{1,2}:\d{2}\b|"
    r"\b\d{1,2}\s+(?:jan|feb|maa|apr|mei\b|jun|jul|aug|sep|okt|nov|dec)|"
    r"\b(?:IBAN|CVC|CVV|geboekt|boekingsnummer)\b", re.I
)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def parse(path, tables):
    text = path.read_text(encoding="utf-8")
    # Links en bestandsnamen mogen cijfers bevatten. Ze worden hieronder apart gecontroleerd.
    plain = re.sub(r"\bhttps://[^\s|]+", "", text) if path.stem == "INFO" else text
    plain = re.sub(r"(?m)^(\| [^|]+ \| )[^|]+", r"\1", plain) if path.stem == "FOTOS" else plain
    check(not SENSITIVE.search(plain), f"{path.name} bevat mogelijk privégegevens")
    result = {}
    section = None
    for num, line in enumerate(text.splitlines(), 1):
        where = f"{path.name} regel {num}"
        if line.startswith("## "):
            section = line[3:].lower()
            continue
        if not line.startswith("|"):
            continue
        check(section in tables and line.endswith("|"), where)
        cells = [v.strip() for v in line[1:-1].split("|")]
        fields = tables[section].split()
        if section not in result:
            check(cells == fields, f"Onjuiste kop in {where}")
            result[section] = None
        elif result[section] is None:
            check(cells == ["---"] * len(fields), where)
            result[section] = []
        else:
            check(len(cells) == len(fields), where)
            row = dict(zip(fields, cells))
            for key, value in row.items():
                check(value or key in OPTIONAL, f"Leeg veld {key} in {where}")
                if key == "kenmerk" and value:
                    marks = value.split(", ")
                    check(len(set(marks)) == len(marks) and set(marks) <= MARKS, f"Onbekend kenmerk in {where}")
                if key == "advies" and value:
                    check(value in ADVICE, f"Onbekend advies in {where}")
                if key == "pos" and value:
                    check(re.fullmatch(r"-?\d{1,2}[.]\d+,-?\d{1,3}[.]\d+", value) and row["zoek"], f"Kaartpunt klopt niet in {where}")
                if key == "kosten":
                    check(value in COSTS, f"Onbekende kosten in {where}")
                if key == "links" and value:
                    check(all(LINK.fullmatch(v) for v in value.split()), f"Link klopt niet in {where}")
                if key == "bestand":
                    check(PHOTO.fullmatch(value), f"Bestand klopt niet in {where}")
                if key in {"dag", "minuten", "km", "omweg", "lopen"}:
                    pattern = r"[0-9]+(?:[.][0-9]+)?" if key in {"km", "lopen"} else r"[0-9]+"
                    check(not value or re.fullmatch(pattern, value), where)
                    row[key] = (float(value) if key in {"km", "lopen"} else int(value)) if value else None
            result[section].append(row)
    for section in tables:
        check(result.get(section) is not None, f"Tabel ontbreekt in {path.name} ({section})")
    return result


def create_trip(folder):
    """Begin met drie lege formats, zonder gegevens uit een eerdere reis."""
    check(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", folder.name), "Ongeldige reiscode")
    folder.mkdir(parents=True, exist_ok=False)
    for name, tables in TABLES.items():
        lines = ["# " + name.capitalize(), ""]
        for section, fields in tables.items():
            columns = fields.split()
            lines.extend(["## " + section.capitalize(), "",
                          "| " + " | ".join(columns) + " |",
                          "| " + " | ".join(["---"] * len(columns)) + " |"])
            if section == "dagen":
                lines.append("| 1 | Gebied | Dagidee |")
            lines.append("")
        (folder / (name + ".md")).write_text("\n".join(lines), encoding="utf-8")


def read_trip(folder):
    check(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", folder.name), "Ongeldige reiscode")
    data = {"schema": "reisbronnen/1", "reis": folder.name}
    for name, tables in TABLES.items():
        data.update(parse(folder / (name + ".md"), tables))
    for name, tables in EXTRA.items():
        file = folder / (name + ".md")
        data.update(parse(file, tables) if file.exists() else {k: [] for k in tables})
    days = [row["dag"] for row in data["dagen"]]
    check(days and days == list(range(1, len(days) + 1)), "Dagen moeten bij 1 beginnen en aansluiten")
    stops = {row["stop"] for row in data["verblijven"]}
    known = {row["bron"] for row in data["activiteiten"]}
    for table, keys in {"verblijven": ("stop", "dag"), "acties": ("id",),
                        "kandidaten": ("stop", "plek"), "activiteiten": ("bron",),
                        "info": ("bron",), "fotos": ("bron", "bestand")}.items():
        seen = set()
        for row in data[table]:
            item = tuple(row[k] for k in keys)
            check(item not in seen, f"Dubbele sleutel in {table}")
            seen.add(item)
            if "dag" in row:
                check(row["dag"] in days, f"Onbekende dag in {table}")
            if table in {"info", "fotos"}:
                check(row["bron"] in known, f"Onbekende bron {row['bron']} in {table}")
            if table == "kandidaten":
                check(row["stop"] in stops, "Kandidaat zonder locatie")
    return data


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("map", type=Path)
    cli.add_argument("--nieuw", action="store_true", help="Maak een nieuwe map met drie sjablonen")
    cli.add_argument("--json", action="store_true", help="Toon alle tabellen als JSON")
    args = cli.parse_args()
    try:
        if args.nieuw:
            create_trip(args.map)
        trip = read_trip(args.map)
        if args.json:
            print(json.dumps(trip, ensure_ascii=False, allow_nan=False))
        else:
            print(trip["reis"], *(f"{k}={len(v)}" for k, v in trip.items() if isinstance(v, list)))
    except (ValueError, OSError) as exc:
        cli.error(str(exc))
