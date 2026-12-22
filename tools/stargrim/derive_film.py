"""The opening's film and the title's loop at 1536 × 864: the opening kit's own renderer, drawn at four times its size
each way by `film.patch`. It renders for about half an hour, so a deploy draws it only while the bucket lacks it."""

import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

PACKS = ("opening",)
HERE = Path(__file__).resolve().parent
# The encoder is pinned, as another version of it writes other bytes than those the art's table names.
# shortcut: the compiler is the machine's, and another version of it draws a few pixels otherwise. The table names what
# GitHub's Ubuntu 26.04 draws; build in a pinned container if the art's bucket must ever be filled again after it.
PIN = "imageio-ffmpeg==0.6.0"
SIZE = "1536x864"
STRIP = """
const fs = require('node:fs'), engine = require('./src/title/engine.cjs'), tex = engine.prepare(), strip = [];
for (let f = 0; f < 160; f++) {
  const mark = engine.metalLayer(tex, f / 25), axis = engine.axisLayer(tex, f / 25);
  for (let i = 0; i < mark.length; i += 4) if (axis[i + 3]) mark.set(axis.subarray(i, i + 4), i);
  strip.push(Buffer.from(mark));
}
fs.writeFileSync('work/word.rgba', Buffer.concat(strip));
"""


def larger(strip, run):
    """The wordmark's frames, RGBA at 256 × 144, four times the size each way by edge-following (xBR), which reads no
    alpha: the colours and the alpha are each enlarged as a picture."""
    def grown(red, green, blue):
        rgb = bytearray(len(red) * 3)
        rgb[0::3], rgb[1::3], rgb[2::3] = red, green, blue
        return run("-f", "rawvideo", "-s", "256x144", "-pix_fmt", "rgb24", "-i", "-",
                   "-vf", "format=bgr0,xbr=4,format=rgb24", "-f", "rawvideo", "-", input=bytes(rgb))

    alpha = strip[3::4]
    # Where the mark is clear its colour is the film's dark, so no edge is drawn towards black.
    colour = grown(*(bytes(value if seen else dark for value, seen in zip(strip[at::4], alpha))
                     for at, dark in enumerate((8, 8, 17))))
    out = bytearray(len(colour) // 3 * 4)
    for at in range(3):
        out[at::4] = colour[at::3]
    out[3::4] = grown(alpha, alpha, alpha)[0::3]
    return out


def derive(stage):
    env = {key: os.environ[key] for key in ("PATH", "HOME", "TMPDIR", "LANG") if key in os.environ}
    with tempfile.TemporaryDirectory() as folder:
        kit = Path(folder) / "kit"
        shutil.copytree(stage / "opening/src", kit / "src")
        (kit / "work").mkdir()

        def call(*command, **options):
            return subprocess.run(command, cwd=kit, env=env, check=True, **options)

        call(sys.executable, "-I", "-m", "venv", f"{folder}/venv")
        python = f"{folder}/venv/bin/python"
        call(python, "-I", "-m", "pip", "--isolated", "--disable-pip-version-check", "install", "-q", "--no-cache-dir",
             "--only-binary=:all:", "--no-deps", PIN)
        ffmpeg = call(python, "-I", "-c", "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())",
                      stdout=subprocess.PIPE, text=True).stdout.strip()

        def run(*args, **options):
            return call(ffmpeg, "-v", "error", *args, stdout=subprocess.PIPE, **options).stdout

        call("patch", "-s", "-p1", "-i", str(HERE / "film.patch"))
        run("-i", str(stage / "opening/assets/worlds.png"), "-f", "rawvideo", "-pix_fmt", "rgb24", "work/worlds.rgb")
        call("node", "-e", STRIP)
        (kit / "work/word4.rgba").write_bytes(larger((kit / "work/word.rgba").read_bytes(), run))
        # One instruction set for every machine, so each draws the same frames.
        call("g++", "-std=c++17", "-O3", "-ffp-contract=off", "-fopenmp", "-march=x86-64-v3", "src/film.cpp",
             "-o", "work/film")

        def draw(first, last, name, *form):
            with subprocess.Popen(["work/film", "range", str(first), str(last)], cwd=kit, env=env,
                                  stdout=subprocess.PIPE) as frames:
                run("-f", "rawvideo", "-s", SIZE, "-r", "25", "-pix_fmt", "rgb24", "-i", "-", *form,
                    "-fflags", "+bitexact", "-flags:v", "+bitexact", name, stdin=frames.stdout)
            if frames.returncode:
                raise ValueError(f"the opening's renderer stopped at {name}")

        def film(first, last, name, speed, *keys):
            draw(first, last, name, "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
                 "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
                 "-c:v", "libvpx-vp9", "-crf", "32", "-b:v", "0", "-deadline", "good", "-cpu-used", speed,
                 "-row-mt", "1", "-threads", "4", "-g", "50", *keys)

        # The title's loop is the film's last 14.4 seconds, and its poster their first frame.
        film(1920, 2280, "title.webm", "2")
        draw(1920, 1921, "title.png")
        film(0, 2280, "flight.webm", "4", "-force_key_frames", "68.96,76.8")
        return {name: (kit / name).read_bytes() for name in ("flight.webm", "title.webm", "title.png")}
