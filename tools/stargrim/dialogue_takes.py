"""Stage the dialogue recordings added after the v15 kit. Only the renderer needs NumPy and SciPy."""

from pathlib import Path
import tempfile

if __package__:
    from . import intake, render_env
else:
    import intake
    import render_env


SOURCE = Path(__file__).resolve().parent / "studio/source/dialogue.py"
TAKES = {"dialogue/" + name for name in ("static", "lattice", "scream", "screech")}
PINS = ("numpy==2.3.5", "scipy==1.17.0")


def render(output):
    render_env.run(output.parent, PINS, (SOURCE, output))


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
