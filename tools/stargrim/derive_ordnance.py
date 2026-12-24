"""Model the ordnance weapons and the Ordnance Pack, cut the hands that hold them out of the game's own sheets, and
give them to the game's own soldier (`ordnance_soldier.py`).

`ordnance_solids.cjs.in` is the workshop, `ordnance_flamethrower.cjs.in` and `ordnance_lobber.cjs.in` the trial's
models, `ordnance_arms.cjs.in` their views and hands, and `ordnance_pack.cjs.in` the page they are packed on. The hands
are the Gatling's, from The Hollow Orbit's arms, and under the Lobber's ladder the Sanguine's, from the Armory.
"""

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import zlib

import derive_armory
import derive_arms
import ordnance_soldier

PACKS = ("mission", "armory", "long-gun-hands", "master", "motion")
HERE = Path(__file__).resolve().parent
SCRIPTS = ("solids", "flamethrower", "lobber", "arms", "pack")


def sheets(stage):
    """The Gatling's sheets in skin and in steel, and the Sanguine's sighted arm in both."""
    arms = derive_arms.armory_of((stage / derive_arms.SOURCE).read_text(encoding="utf-8"))
    clips = arms["guns"]["Gatling"]["clips"]
    skin, steel = ({clip: arms["art"][tone]["Gatling" + clip] for clip in clips} for tone in ("2", "6"))
    guns = json.loads(derive_armory.firearms((stage / derive_armory.SOURCE).read_bytes())["firearms.json"])
    extra = json.loads((stage / derive_armory.HANDS).read_bytes())
    body, hand = guns["views"]["Sanguine"]["rest"]["cells"][-1], extra["views"]["Sanguine"][2]["rest"]
    return {
        "skin": skin, "steel": steel, "columns": {clip: spec["columns"] for clip, spec in clips.items()},
        # The skin's own steps, darkest first, out of the blue-green-red the arms keep them in.
        "colours": [(c & 255) << 16 | c & 0xff00 | c >> 16 & 255 for c in arms["beacon"]["colors"][2][1:]],
        "aim": {
            "body": guns["atlases"][guns["at"][body[0]][0]], "gun": {"at": body[1:3], "box": guns["at"][body[0]]},
            "hands": extra["atlases"][extra["at"][hand[0]][0]], "hand": {"at": hand[1:3], "box": extra["at"][hand[0]]},
        },
    }


def arms(stage):
    parts = [(HERE / f"ordnance_{name}.cjs.in").read_text(encoding="utf-8") for name in SCRIPTS]
    icons = (HERE / "ordnance_icons.txt").read_text(encoding="utf-8")
    parts.append(f"main({json.dumps(sheets(stage))}, {json.dumps(icons)});")
    drawn = subprocess.run(["node", "--permission", "--input-type=commonjs", "-"], input="\n".join(parts).encode(),
                           stdout=subprocess.PIPE, check=True).stdout
    return {"arms.bin": zlib.compress(drawn, 9)}


def derive(stage):
    with ThreadPoolExecutor(max_workers=2) as pool:
        held, worn = pool.submit(arms, stage), pool.submit(ordnance_soldier.derive, stage)
        return {**held.result(), **worn.result()}
