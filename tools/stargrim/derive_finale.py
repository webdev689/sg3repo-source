"""Compose the music of the intro's finale: its fights, the film of the Axis, and the vessel after it."""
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
    """The scores are the source. There is no external audio pack to download."""
    return {
        f"{name}.wav": music
        for score, pieces in SCORES.items()
        for name, music in zip(pieces, compose(score, *pieces))
    }
