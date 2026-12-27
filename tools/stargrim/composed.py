"""Compose the reference arrangements of the finale's music and the vessel's, kept to compare with. No deploy makes
them: the game plays the finished recordings of the score pack, `score-r5` in packs.tsv."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess

HERE = Path(__file__).parent


def compose(score: str, *pieces: str) -> list[bytes]:
    """Play the pieces of `score`, or the one it holds, on the kit's instruments."""
    script = b"".join((HERE / name).read_bytes() for name in ("scoreKit.cjs.in", score))
    play = ["node", "--permission", "--input-type=commonjs", "-"]

    def piece(name: str) -> bytes:
        return subprocess.check_output([*play, name] if name else play, input=script)

    with ThreadPoolExecutor(4) as players:
        return list(players.map(piece, pieces or ("",)))
