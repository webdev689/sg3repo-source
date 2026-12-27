"""Compose the reference arrangements of the finale's music: its fights, the film of the Axis, and the vessel after it.
The game plays the recordings in `score-r5/finale`."""
if __package__:
    from .composed import compose
else:
    from composed import compose

PACKS = ()
SCORES = {
    "roadScore.cjs.in": ("mend", "depart", "chase", "tank"),
    "axisScore.cjs.in": ("axis",),
    "aboardScore.cjs.in": ("elegy", "terms"),
}


def derive(stage):
    """The scores beside this file are all it reads: there is no audio pack to download."""
    return {
        f"{name}.wav": music
        for score, pieces in SCORES.items()
        for name, music in zip(pieces, compose(score, *pieces))
    }
