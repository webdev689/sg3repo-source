"""Commander v5's native rig, exposed crew pixels and wardrobe strips in a single asset.

Only read literals. The package's CommonJS code never runs during deployment.
"""

import ast
import json
import re

PACKS = ("commander",)


def rows(script, name):
    block = re.search(rf"^const {name}=(\[.*?^\])", script, re.M | re.S)
    if not block:
        raise ValueError(f"Missing Commander strip {name}")
    literal = re.sub(r"//[^\n]*", "", block[1]).replace("null", "None")
    return ast.literal_eval(literal)


def rgba(hexcode):
    return int.from_bytes(bytes.fromhex(hexcode) + b"\xff", "little")


def derive(stage):
    root = stage / "commander" / "Commander" / "Source"
    head = (root / "head.cjs").read_text(encoding="utf-8")
    hat = (root / "hat.cjs").read_text(encoding="utf-8")
    data = json.loads((root / "poses.json").read_bytes())
    data["crew"] = json.loads((root / "crew.json").read_bytes())
    for key in ("wraps", "cuts", "knots", "farPart"):
        data[key] = rows(head, key)
    data["pigment"] = [[rgba(col) for col in group.split()] for group in rows(head, "pigment")]
    data["caps"] = [[], *(rows(hat, name) for name in ("peaked", "watch", "beret"))]
    data["ink"] = {key: rgba(col) for key, col in re.findall(r"(\w):'([0-9A-F]{6})'", hat)}
    if len(data["crew"]["styles"]) != 36 or any(len(group) != 8 for group in data["caps"][1:]):
        raise ValueError("Incomplete Commander faces or hats")
    return {"rig.json": json.dumps(data, separators=(",", ":"), sort_keys=True).encode()}
