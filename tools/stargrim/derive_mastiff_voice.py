"""Stage the pinned Mastiff bank or extract it from a local review build. Never execute the page."""

from base64 import b64decode
from hashlib import sha256

if __package__:
    from . import art
else:
    import art

PACKS = ("mastiff",)
BANK = "Stargrim-Mastiff-R4.bin"
SOURCE = "Stargrim-Mastiff-R3.html"
CURRENT = "Stargrim-Mastiff-R4.html"
TAG = b'<script type="application/octet-stream" id="mastiff-sound">'


def embedded(path):
    page = path.read_bytes()
    if page.count(TAG) != 1:
        raise ValueError(f"Expected one mastiff-sound block in {path.name}")
    payload, end, _ = page.partition(TAG)[2].partition(b"</script>")
    if not end:
        raise ValueError(f"Unclosed mastiff-sound block in {path.name}")
    return b64decode(b"".join(payload.split()), validate=True)


def local(cache):
    """Accept a review file in place of the standard downloaded pack."""
    return any((cache / name).exists() or (cache / name).is_symlink() for name in (BANK, CURRENT, SOURCE))


def derive(stage):
    """Use a local review build or the raw bank staged by intake."""
    if stage.resolve().is_relative_to(art.ROOT):
        raise ValueError("Choose a Mastiff cache outside the checkout")
    rows = art.table(art.TABLE.read_text(encoding="utf-8"))
    for name in (BANK, CURRENT, SOURCE, "mastiff/" + BANK):
        path = stage / name
        if path.is_symlink() or (path.exists() and not path.is_file()):
            raise ValueError(f"Supply {path} as a regular file")
        if path.is_file():
            break
    else:
        raise ValueError(f"Supply {BANK}, {CURRENT} or {SOURCE} in {stage}")
    bank = path.read_bytes() if path.name == BANK else embedded(path)
    row = ("mission/mastiff/voice", "derived/mastiff_voice/cues.bin", sha256(bank).hexdigest(), len(bank))
    if row not in rows:
        raise ValueError(f"The sound bank in {path.name} does not match the art table")
    return {"cues.bin": bank}
