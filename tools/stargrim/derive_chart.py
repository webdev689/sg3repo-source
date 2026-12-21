"""Rebuild the Iron Vow's Conquest WebGPU 2.1 navigation chart from the staged v3 pack."""

import hashlib
import json
from pathlib import Path
import tempfile

if __package__:
    from . import render_env
else:
    import render_env

PACKS = ("conquest",)
SOURCE = Path("conquest/Stargrim-Conquest-v3")
BAKE = Path(__file__).with_name("bake_conquest_chart.py").resolve()
PINS = (
    "Pillow==13.0.0", "fonttools==4.61.1", "brotli==1.2.1", "CairoSVG==2.9.1",
    "cairocffi==1.7.1", "cffi==2.1.1", "pycparser==3.0", "cssselect2==0.10.1",
    "defusedxml==0.7.1", "tinycss2==1.5.1", "webencodings==0.6.1",
)
# Both kits carry this scenario. The v3 territory polygons also match, up to the three crest paths.
SCENARIO = "3bcd44b9e6a11d946813148ad53c2c6e1bbea017d2e928e0e14c2b427f60fd7a"
TERRITORIES = "0b64ff1946212e186e79f4b1154a1ee6da9e7203bde0bbbeeeebd03b5a020343"


def verified(path: Path, digest: str) -> bytes:
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unrecognised Conquest chart input: {path.name}")
    return data


def geography(source: dict) -> bytes:
    """Keep the authored order and coordinates. The review's simulated front is never game state."""
    def keep(record, names):
        return {name: record[name] for name in names}

    chart = {
        "factions": [keep(f, ("id", "name", "short", "color")) for f in source["factions"]],
        "sectors": [keep(s, ("id", "name", "brief")) for s in source["sectors"]],
        "systems": [keep(s, ("id", "name", "sector", "palette", "brief")) for s in source["systems"]],
        "worlds": [],
    }
    for body in source["worlds"]:
        world = keep(body, ("id", "name", "system", "seed", "kind", "ring", "brief"))
        world["regions"] = [keep(r, ("id", "name", "lon", "lat")) for r in body["regions"]]
        chart["worlds"].append(world)
    return json.dumps(chart, separators=(",", ":")).encode()


def derive(stage: Path) -> dict[str, bytes]:
    kit = stage / SOURCE
    scenario = verified(kit / "handoff/scenario.json", SCENARIO)
    polygons = verified(kit / "handoff/territories.json", TERRITORIES)
    for index, sector in enumerate(json.loads(polygons)["sectors"]):
        # Same path metadata as WebGPU 2.1. The game reads the three crests from the atlas.
        polygons = polygons.replace(f'art/sector{index}.png'.encode(),
                                    f'handoff/crests/{sector["id"]}.svg'.encode())
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        render_env.run(root, PINS, (BAKE, kit, root))
        return {
            "scenario.json": geography(json.loads(scenario)),
            "territories.json": polygons,
            "hud.png": (root / "hud.png").read_bytes(),
            "hud.json": (root / "hud.json").read_bytes(),
        }
