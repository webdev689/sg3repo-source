"""Fit the coded guns to the Armory R5 actors, using the mission's garment and socket encoder."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
# On a branch predating tools/stargrim, point PYTHONPATH at the shared tools checkout.
sys.path.insert(0, str(HERE.parents[1]))
from stargrim import actor_armory, intake


def program(path):
    # Check the entire pack before actor_armory verifies the embedded renderer.
    html = path.read_bytes()
    intake.digest(BytesIO(html), intake.read_rows("packs.tsv", "key")["armory"])
    source = actor_armory.program(html)

    # Each of the seven R5 rigs paints its weapon through dot after the arms
    # and before the light pass. Keep the original pose, reload anchors, depth
    # tests and cloth writes. Only the legacy weapon's paint is suppressed.
    dot = b"  function dot(x,y,Z,col"
    light = b"  // Render the light pass behind or in front of the figure by projected depth."
    cell = b"function gunCell(fx){"
    encoder = b"const key = process.argv[2];"
    if source.count(dot) != 7 or source.count(light) != 7 or source.count(cell) != 1 or source.count(encoder) != 1:
        raise ValueError("Unexpected Armory R5 actor hooks")
    # Change the contact before R5 solves its original arm chain. The
    # Saturnian long guns share this one support-hand implementation.
    support = b"const leftHand=pos(mix(spec.grasp,spec.raised,drive),spec.support,spec.depth+.38)"
    if source.count(support) != 1:
        raise ValueError("Unexpected Armory R5 support hand")
    source = source.replace(support, b"const leftHand=fieldSupport(pos,spec,mesh,mix(spec.grasp,spec.raised,drive))")
    # Reuse the native light pass for the actual fitted muzzle. Sickle
    # emits from the upper lens only. The lower tube is a slide guide.
    for marker in (b"const [X,Y,Z]=front,flare=spec.bloom*pulse", b"const [X,Y,Z]=front\n   const span=spec.bloom*[0,10.8,"):
        start = b"  if(pulse){\n   " + marker
        if source.count(start) != 1:
            raise ValueError("Unexpected Armory R5 muzzle light")
        source = source.replace(start, b"""  if(pulse && !(fitted?.gun.saturnian && fitted.keys.includes('silencer'))){
   const beam=fieldFlare(world,front,nose,spec.face)
   """ + marker)
    source = source.replace(b"for(const b of spec.beams)", b"for(const b of fitted ? [0] : spec.beams)")
    for ray in (b"nose+j,b)", b"nose+1.32+j*.42,b+j*dir)", b"nose+j*(k?.69:1)"):
        if source.count(b"world(" + ray) != 1:
            raise ValueError("Unexpected Armory R5 beam root")
        source = source.replace(b"world(" + ray, b"beam(" + ray)
    source = source.replace(dot, b"  const dot = fitted ? () => {} : fieldDot;\n  function fieldDot(x,y,Z,col")
    source = source.replace(light, b"""  if (fitted) {
    const palm = fitted.gun.thermal ? null : [...proj(leftHand), depth(leftHand)];
    const muzzle = drawField(world, fieldDot, front, palm);
    anchor[0] = [round(muzzle[0]), round(muzzle[1])];
  }
""" + light)
    source = source.replace(cell, cell + b"\n fieldPose(fx);")
    before, after = source.split(encoder)
    return before, encoder + after


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("armory", type=Path, help="Path to the original Armory R5 HTML")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="Run the field checks in the R5 renderer")
    mode.add_argument("--viewer", action="store_true", help="Emit the fitted R5 workbench script on stdout")
    mode.add_argument("--output", type=Path, help="Write actors.bin or the selected compressed chunk")
    parser.add_argument("--samples", action="store_true", help="Include 96x80 RGBA samples in --check JSON")
    parser.add_argument("--key", metavar="GUN/N", choices=list(actor_armory.keys()),
                        help="Encode one R5 key (e.g. Equinox/0), otherwise encode the whole bank")
    parser.add_argument("--jobs", type=int, default=3, help="Number of parallel bank encoders")
    parser.add_argument("--fit", help="For one chunk, select the inventory row sight-barrel-grip-mag")
    args = parser.parse_args()
    if args.jobs < 1:
        parser.error("--jobs must be positive")
    if args.fit and not args.key:
        parser.error("--fit requires --key")
    if not args.output and args.key:
        parser.error("--key requires --output")
    if args.samples and not args.check:
        parser.error("--samples requires --check")
    if args.output and args.output.resolve() == args.armory.resolve():
        parser.error("Keep the original Armory HTML intact")

    before, encoder = program(args.armory)
    models = json.loads((HERE.parent / "out/field/models.json").read_bytes())
    renderer = (HERE / "render.js").read_bytes()
    if args.fit:
        model = models.get(args.key.split("/")[0])
        if model is None or args.fit not in model["rows"]:
            parser.error("Unknown fit for this actor")
        model["fit"] = args.fit
    if not args.key:
        missing = set(actor_armory.GUNS) - {"Horizon", "Firmament", "Oracle", "Warden", "Undertow"} - models.keys()
        if missing:
            parser.error(f"Missing models {sorted(missing)}")

    def script(field, tail):
        # Keep the model data inside R5's strict-mode closure. Node reads
        # only stdin and needs no permission to open files or import code.
        data = json.dumps(field, separators=(",", ":"), allow_nan=False).encode()
        return b"\n".join((before, b"const FIELD = " + data + b";", renderer, tail))

    if args.viewer:
        # The workbench renders from current selections using the same R5
        # closure and fitted solids as the field encoder. No actor cache.
        viewer = (HERE / "viewer.js").read_bytes() + b"\n})();\n"
        selected = {k: v for k, v in models.items() if v.get("saturnian")}
        sys.stdout.buffer.write(script(selected, viewer))
        return

    if args.check:
        check = (HERE / "check.cjs").read_bytes() + b"\n})();\n"
        command = ["node", "--permission", "--input-type=commonjs", "-"]
        if args.samples:
            command.append("--samples")
        subprocess.run(command, input=script(models, check), check=True)
        return

    def chunk(key):
        # Keep each encoder worker within actor_armory's Node heap limit.
        name = key.split("/")[0]
        field = {name: models[name]} if name in models else {}
        return actor_armory.weapon(script(field, encoder), key)

    if args.key:
        data = chunk(args.key)
    else:
        keys = list(actor_armory.keys())
        with ThreadPoolExecutor(max_workers=args.jobs) as pool:
            data = actor_armory.pack(dict(zip(keys, pool.map(chunk, keys), strict=True)))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(data)


if __name__ == "__main__":
    main()
