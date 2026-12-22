"""The opening's film with its prompt in two words, as the laws on text have it: ChatGPT's film as it stands up to the
last keyframe before the prompt, then the title drawn by the opening kit's own renderer with only the prompt changed."""

import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

PACKS = ("opening",)
# The encoder is pinned, as another version of it writes other bytes than those the art's table names.
PIN = "imageio-ffmpeg==0.6.0"
# A keyframe of the film, 1.4 seconds before the prompt comes in, and the frames the film holds.
FIRST, FRAMES, RATE = 1824, 2280, 25
# The prompt, and the marks each side of it, which close in on the shorter line.
PROMPT = (('"PRESS TO START"', '"PRESS START"', 2), ("s*(66+", "s*(54+", 1))
# What the kit's `maps.cjs` writes for the renderer, without the package it reads its picture with.
STRIP = """
const fs = require('node:fs'), engine = require('./src/title/engine.cjs'), tex = engine.prepare(), strip = [];
for (let f = 0; f < 160; f++) {
  const mark = engine.metalLayer(tex, f / 25), axis = engine.axisLayer(tex, f / 25);
  for (let i = 0; i < mark.length; i += 4) if (axis[i + 3]) mark.set(axis.subarray(i, i + 4), i);
  strip.push(Buffer.from(mark));
}
fs.writeFileSync('work/word.rgba', Buffer.concat(strip));
"""
# glibc rounds these two better from one version to the next, which moves a pixel here and there. Rounded from double,
# they come out as its newest does (2.43), whatever the machine has.
EXACT = """
#include <cmath>
extern "C" float asinf(float x) noexcept { return float(std::asin(double(x))); }
extern "C" float atan2f(float y, float x) noexcept { return float(std::atan2(double(y), double(x))); }
"""


def reworded(source):
    """The title's source with the prompt's words changed, refused if it is not the source this was written for."""
    for old, new, times in PROMPT:
        if source.count(old) != times:
            raise ValueError(f"the opening kit's title does not hold {old} {times} times")
        source = source.replace(old, new)
    return source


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
            call(ffmpeg, "-v", "error", *args, **options)

        title = kit / "src/signature.hpp"
        title.write_text(reworded(title.read_text(encoding="utf-8")), encoding="utf-8")
        run("-i", str(stage / "opening/assets/worlds.png"), "-f", "rawvideo", "-pix_fmt", "rgb24", "work/worlds.rgb")
        call("node", "-e", STRIP)
        (kit / "work/exact.cpp").write_text(EXACT, encoding="utf-8")
        # One instruction set for every machine, so each draws the same frames.
        call("g++", "-std=c++17", "-O3", "-ffp-contract=off", "-fopenmp", "-march=x86-64-v3", "src/film.cpp",
             "work/exact.cpp", "-o", "work/film")
        with subprocess.Popen(["work/film", *(str(n / RATE) for n in range(FIRST, FRAMES))], cwd=kit, env=env,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as frames:
            # The kit's own settings (its `web.sh`), its keyframes in the same places.
            run("-f", "rawvideo", "-s", "384x216", "-r", str(RATE), "-pix_fmt", "rgb24", "-i", "-",
                "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv444p", "-colorspace", "bt709",
                "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
                "-c:v", "libvpx-vp9", "-crf", "19", "-b:v", "0", "-deadline", "good", "-cpu-used", "4",
                "-row-mt", "1", "-threads", "4", "-g", "50", "-force_key_frames", str((1920 - FIRST) / RATE),
                "-fflags", "+bitexact", "-flags:v", "+bitexact", "-an", "title.webm", stdin=frames.stdout)
        if frames.returncode:
            raise ValueError("the opening's renderer stopped")
        run("-i", str(stage / "opening/work/flight.webm"), "-frames:v", str(FIRST), "-c", "copy",
            "-fflags", "+bitexact", "flight.webm")
        (kit / "parts.txt").write_text(f"file flight.webm\nduration {FIRST / RATE}\nfile title.webm\n", encoding="utf-8")
        run("-f", "concat", "-i", "parts.txt", "-c", "copy", "-fflags", "+bitexact", "film.webm")
        return {"film.webm": (kit / "film.webm").read_bytes()}
