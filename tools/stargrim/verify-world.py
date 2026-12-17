"""Compare local preview data with the Conquest and Vessel source archives.

Pass the Conquest ZIP first and the Vessel ZIP second. No files are extracted.
Board angles run clockwise from the sector axis. Add center_deg clockwise from the right.
Each polar pair is degrees,radius. Join the last boundary vertex to the first.
Region longitude and latitude are in radians, positive south. A dash means no value.
Deck positions use metres with +Y up and -Z forward. The separate hull has different axes.
Display corners match UV pairs in order. UV starts top left. Atlas rectangles omit the gutter.
"""

import argparse
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
FIXTURE = "local-fixture"


def cell(value):
    if value is None:
        return "-"
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value)


def points(vertices):
    return " ".join(",".join(map(str, vertex)) for vertex in vertices)


def table(name, header, records, total):
    if len(records) != total:
        raise ValueError(f"{name} expected {total} rows and found {len(records)}")
    text = ["\t".join(header.split())]
    for record in records:
        fields = list(map(cell, record))
        if len(fields) != len(header.split()) or any(set(f) & set("\t\r\n") for f in fields):
            raise ValueError(f"{name} malformed row {len(text) + 1}")
        text.append("\t".join(fields))
    return name + ".tsv", "\n".join(text) + "\n"


def campaign(archive):
    with ZipFile(archive) as source:
        prefix = "Stargrim-Conquest-v3/handoff/"
        data = json.loads(source.read(prefix + "scenario.json"))
        chart = json.loads(source.read(prefix + "territories.json"))
    if data["authority"] != FIXTURE or data["schema"] != "stargrim-conquest-preview-1":
        raise ValueError("Expected local Conquest preview data")
    if chart["hub"] != "raum":
        raise ValueError("Expected Raum as the protected hub")

    board, regions, activities = [], [], []
    fronts = {s["id"]: s for s in chart["sectors"]}
    shapes = {t["worldId"]: t for s in fronts.values() for t in s["territories"]}
    for f in data["factions"]:
        board.append((FIXTURE, "faction", f["id"], None, f["name"], f["short"], f["color"], None, None))
    for s in data["sectors"]:
        front = fronts[s["id"]]
        board.append((FIXTURE, "sector", s["id"], None, s["name"], None, front["crest"],
                      front["centerDegrees"], s["brief"]))
    for s in data["systems"]:
        board.append((FIXTURE, "system", s["id"], s["sector"], s["name"], None, s["palette"], None, s["brief"]))
    for w in data["worlds"]:
        kind = "hub" if w["id"] == chart["hub"] else "world"
        board.append((FIXTURE, kind, w["id"], w["system"], w["name"], w["kind"], w["seed"], w["ring"], w["brief"]))
        if kind == "world":
            t = shapes.pop(w["id"])
            board.append((FIXTURE, "territory", w["id"], w["system"], w["name"], None, t["band"],
                          points([t["anchor"]]), points(t["boundary"])))
        for r in w["regions"]:
            regions.append((FIXTURE, r["id"], w["id"], r["name"], r["lon"], r["lat"], r["holder"], r["lattice"]))
            for a in r["activities"]:
                activities.append((FIXTURE, a["id"], r["id"], a["type"], a["name"],
                                   a["difficulty"], a["objective"]))
    if shapes:
        raise ValueError("Unexpected territory")
    keys = {
        "faction": "short color",
        "sector": "_ crest center_deg brief",
        "system": "_ palette _ brief",
        "world": "kind seed ring brief",
        "hub": "kind seed ring brief",
        "territory": "_ band anchor_deg_radius boundary_deg_radius",
    }
    attributes = "short color crest center_deg palette kind seed ring band "
    attributes += "anchor_deg_radius boundary_deg_radius brief"
    records = []
    for row in board:
        values = dict(zip(keys[row[1]].split(), row[5:]))
        records.append((*row[:5], *(values.get(column) for column in attributes.split())))
    yield table("conquest-board", "authority record id parent name " + attributes, records, 87)
    yield table("conquest-regions", "authority id world name lon_rad lat_south_rad holder lattice", regions, 184)
    yield table("conquest-activities", "authority id region type name difficulty objective", activities, 552)


def stations(archive):
    with ZipFile(archive) as source:
        nav = json.loads(source.read("Integration/nav.json"))
        displays = json.loads(source.read("Integration/displays.json"))
        decks = json.loads(source.read("Integration/modules.json"))["scenes"]["Decks"]
    if (decks["up"], decks["forward"], decks["units"]) != ("+Y", "-Z", "m"):
        raise ValueError("Deck basis mismatch")
    zones = {g["name"]: g["zone"] for g in decks["groups"]}
    screens = {s["station"]: s for s in displays["screens"]}

    def display(screen):
        if not screen:
            return (None,) * 4
        return (screen["material"], points(screen["corners"]), points(screen["uv"]), points([screen["atlasRect"]]))

    rows = []
    for station in nav["stations"]:
        key = station["id"]
        pane = screens.pop(key, None)
        if key.startswith("pad"):
            group = f"Transmat {int(key[3:]):02d}"
        elif key == "airlock":
            group = "Airlock interlock"
        else:
            group = pane["group"]
        rows.append((FIXTURE, key, zones[group], group, "Socket / " + key, station["x"], station["y"],
                     station["z"], station["range"], *display(pane)))
    if screens or len(rows) != 8:
        raise ValueError("Unmatched station or display")
    for pane in displays["passiveRepeaters"]:
        group = pane["group"]
        rows.append((FIXTURE, None, zones[group], group, None, None, None, None, None, *display(pane)))
    return table("vessel-stations", "authority station zone group socket x_m y_m z_m range_m material "
                 "corners_xyz_m uv atlas_xywh_px", rows, 9)


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("conquest_zip", type=Path)
    args.add_argument("vessel_zip", type=Path)
    inputs = args.parse_args()
    for name, expected in [*campaign(inputs.conquest_zip), stations(inputs.vessel_zip)]:
        current = (ROOT / name).read_text(encoding="utf-8")
        if current != expected:
            raise SystemExit(f"{name} differs from the supplied preview data")
        print(name, len(expected.splitlines()) - 1, "rows verified")


if __name__ == "__main__":
    main()
