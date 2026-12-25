"""Compose the game's own music as the game is deployed. The game only plays the resulting PCM."""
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
