"""Write the Keel deck's blocks, which the orbit's walking reads, from a Hollow Orbit reference into Rust."""

import argparse
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "crates/mission/src/deck_blocks.rs"
HEAD = """//! The Keel deck's blocks, `DECK.blocks` in the reference's `assets/keel.js`, written by
//! `tools/stargrim/mission_deck.py`: each `[x, z, w, d]`, a box the orbit's walking keeps out of.

pub const BLOCKS: [[f64; 4]; {count}] = [
"""


def number(text):
    """A JSON number's own text as a Rust float, so it reads to the same bits."""
    return text if any(mark in text for mark in ".eE") else text + ".0"


def blocks(keel):
    """The deck's blocks from keel.js's text, each as its four numbers' texts."""
    line = next((line for line in keel.splitlines() if line.startswith("const DECK=")), None)
    if line is None:
        raise ValueError("keel.js has no DECK")
    deck = json.loads(line[len("const DECK="):].rstrip(";"), parse_float=str, parse_int=str)
    found = deck.get("blocks")
    if not found or any(sorted(block) != ["d", "w", "x", "z"] for block in found):
        raise ValueError("DECK.blocks is not a list of x, z, w, d")
    return [[number(block[key]) for key in "xzwd"] for block in found]


def rust(keel):
    """The Rust file for keel.js's text."""
    found = blocks(keel)
    rows = "".join("    [" + ", ".join(block) + "],\n" for block in found)
    return HEAD.format(count=len(found)) + rows + "];\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("keel_js", type=Path, help="assets/keel.js of the extracted reference")
    OUT.write_text(rust(parser.parse_args().keel_js.read_text(encoding="utf-8")), encoding="utf-8")
    print("Wrote", OUT)
