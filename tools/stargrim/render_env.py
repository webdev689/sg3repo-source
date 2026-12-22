"""Keep the renderer dependencies and credentials of a deploy separate."""

import os
import subprocess
import sys


def installed(env, pins):
    """Probe the same isolated interpreter that will do the render, ignoring user sites and PYTHONPATH."""
    probe = ("from importlib.metadata import version\n"
             "import sys\n"
             "for pin in sys.argv[1:]:\n"
             "    name, expected = pin.split('==')\n"
             "    if version(name) != expected: sys.exit(1)")
    result = subprocess.run([sys.executable, "-I", "-B", "-c", probe, *pins], env=env, stderr=subprocess.DEVNULL)
    return result.returncode == 0


def run(folder, pins, *commands):
    """Run trusted art tools in the supplied temporary directory with their pinned wheels."""
    # A deploy has bucket credentials. Neither pip nor the studio needs them.
    keep = ("PATH", "HOME", "SYSTEMROOT", "TMP", "TEMP", "TMPDIR", "USERPROFILE", "LANG")
    env = {key: os.environ[key] for key in keep if key in os.environ}
    env.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")
    python = sys.executable
    if not installed(env, pins):
        if sys.version_info < (3, 11):
            raise ValueError("Art rendering needs Python 3.11 or later.")
        # Binary wheels only. Keep the environment and outputs in the same disposable directory.
        venv = folder / "venv"
        subprocess.run([python, "-I", "-B", "-m", "venv", str(venv)], env=env, check=True)
        python = str(venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python"))
        subprocess.run([python, "-I", "-B", "-m", "pip", "--isolated", "--disable-pip-version-check",
                        "install", "--no-cache-dir", "--only-binary=:all:", "--no-deps", *pins], env=env, check=True)
    for command in commands:
        subprocess.run([python, "-I", "-B", *map(str, command)], env=env, check=True)
