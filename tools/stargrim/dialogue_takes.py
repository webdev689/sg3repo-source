"""Stage the dialogue recordings added after the v15 kit. Only the renderer needs NumPy and SciPy."""

import os
from pathlib import Path
import subprocess
import sys
import tempfile

if __package__:
    from . import intake
else:
    import intake


SOURCE = Path(__file__).resolve().parent / "studio/source/dialogue.py"
TAKES = {"dialogue/" + name for name in ("static", "lattice", "scream", "screech")}
PINS = ("numpy==2.3.5", "scipy==1.17.0")


def installed(env):
    """Probe the same isolated interpreter that will do the render, ignoring user sites and PYTHONPATH."""
    probe = ("from importlib.metadata import version\n"
             "import sys\n"
             "for pin in sys.argv[1:]:\n"
             "    name, expected = pin.split('==')\n"
             "    if version(name) != expected: sys.exit(1)")
    result = subprocess.run([sys.executable, "-I", "-B", "-c", probe, *PINS], env=env, stderr=subprocess.DEVNULL)
    return result.returncode == 0


def render(output):
    # A deploy has bucket credentials. Neither pip nor the studio needs them.
    keep = ("PATH", "HOME", "SYSTEMROOT", "TMP", "TEMP", "TMPDIR", "USERPROFILE", "LANG")
    env = {key: os.environ[key] for key in keep if key in os.environ}
    env.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")
    python = sys.executable
    if not installed(env):
        if sys.version_info < (3, 11):
            raise ValueError("The dialogue renderer needs Python 3.11 or later.")
        # Binary wheels only. Keep the environment and outputs in the same disposable directory.
        venv = output.parent / "venv"
        subprocess.run([python, "-I", "-B", "-m", "venv", str(venv)], env=env, check=True)
        python = str(venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python"))
        subprocess.run([python, "-I", "-B", "-m", "pip", "--isolated", "--disable-pip-version-check",
                        "install", "--no-cache-dir", "--only-binary=:all:", "--no-deps", *PINS], env=env, check=True)
    subprocess.run([python, "-I", "-B", str(SOURCE), str(output)], env=env, check=True)


def stage(takes, target):
    """Publish only the requested takes, checked against the same table as the kit files."""
    if not takes:
        return
    if target.resolve().is_relative_to(SOURCE.parents[4]):
        raise ValueError("Keep the dialogue recordings outside the checkout")
    with tempfile.TemporaryDirectory() as temp:
        output = Path(temp) / "recordings"
        render(output)
        for name, source, sha, size in takes:
            if name not in TAKES or source != name + ".wav":
                raise ValueError(f"Unknown dialogue recording {source}")
            wave = output / Path(source).name
            intake.check_file(wave, {"file": source, "sha256": sha, "bytes": size})
        for _, source, _, _ in takes:
            dest = target / source
            dest.parent.mkdir(parents=True, exist_ok=True)
            with (output / dest.name).open("rb") as data, dest.open("xb") as dest_file:
                dest_file.write(data.read())
