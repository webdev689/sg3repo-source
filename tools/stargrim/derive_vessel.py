"""Compose the reference arrangement of the vessel's theme. The game plays the longer recording in `score-r5/vessel`."""
if __package__:
    from .composed import compose
else:
    from composed import compose

PACKS = ()


def derive(stage):
    """The score beside this file is all it reads: there is no audio pack to download."""
    return {"theme.wav": compose("vesselTheme.cjs.in")[0]}
