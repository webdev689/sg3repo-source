"""Compose the vessel's own theme."""
if __package__:
    from .composed import compose
else:
    from composed import compose

PACKS = ()


def derive(stage):
    """The score is the source. There is no external audio pack to download."""
    return {"theme.wav": compose("vesselTheme.cjs.in")[0]}
