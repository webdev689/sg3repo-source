"""Rebuild the v15 masters offline or compare an existing render to the approved set."""

import argparse
import hashlib
import os
from pathlib import Path
import subprocess
import sys

STUDIO = Path(__file__).resolve().parent
REPO = STUDIO.parents[2]
FAMILIES = ("hull", "foley", "movement15", "wreck15", "signals15", "creatures", "compose", "cinema")
# The homecoming combines the court bed, boot and cloth, transmat, and desk signal.
CINEMA_INPUTS = {"hull", "movement15", "wreck15", "signals15"}


def verify(folder):
    lines = (STUDIO / "approved.sha256").read_text(encoding="utf-8").splitlines()
    expected = {name: digest for digest, name in (line.split() for line in lines)}
    actual = {}
    for path in sorted((folder / "masters").glob("*.wav")):
        with path.open("rb") as stream:
            actual[path.name] = hashlib.file_digest(stream, "sha256").hexdigest()
    if actual != expected:
        for name in sorted(actual.keys() | expected.keys()):
            if actual.get(name) != expected.get(name):
                status = "missing" if name not in actual else "extra" if name not in expected else "changed"
                print(f"{status}  {name}", file=sys.stderr)
        raise SystemExit("Render differs from the approved v15 masters")
    print(f"Matched all {len(expected)} approved v15 masters byte for byte.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New folder outside the checkout")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify-only", action="store_true", help="Check existing WAVs without rendering")
    mode.add_argument("--only", choices=FAMILIES, help="Render one family and its inputs for audition")
    args = parser.parse_args()
    output = args.output.expanduser().resolve()
    if args.verify_only:
        verify(output)
        return
    if output.is_relative_to(REPO) or output.exists():
        parser.error("Choose a new output folder outside the checkout.")
    if not __debug__:
        parser.error("Studio QA requires Python assertions. Remove -O and PYTHONOPTIMIZE.")

    output.mkdir(parents=True)
    env = dict(os.environ, STARGRIM_STUDIO=str(output), OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")
    env.pop("CHECK_ONLY", None)
    targets = {args.only} if args.only else set(FAMILIES)
    if "cinema" in targets:
        targets.update(CINEMA_INPUTS)
    for family in FAMILIES:
        if family in targets:
            print(f"Rendering {family}", flush=True)
            script = STUDIO / "source" / f"{family}.py"
            subprocess.run([sys.executable, "-B", str(script)], env=env, cwd=output, check=True)
    if not args.only:
        verify(output)


if __name__ == "__main__":
    main()
