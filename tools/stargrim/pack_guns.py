"""Put the three files tools/guns draws for the mission in one zip, and print the rows that pin it:
`pack_guns.py out/coded-guns out/Stargrim-Coded-Guns-R2.zip`."""
from hashlib import sha256
from pathlib import Path
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

if __package__:
    from . import intake
else:
    import intake

FILES = ("firearms.json", "fits.json", "actors.bin")
# A zip keeps the date of each file in it. One date for them all makes the same zip of the same files.
DATE = (2026, 12, 26, 0, 0, 0)


def pack(folder, out):
    with ZipFile(out, "x") as archive:
        for name in FILES:
            entry = ZipInfo(name, DATE)
            entry.external_attr = 0o644 << 16
            archive.writestr(entry, (folder / name).read_bytes(), ZIP_DEFLATED)


def rows(path):
    """The pack's row in each table that pins it, with the name, size and hash of the zip at `path`."""
    data = path.read_bytes()
    was = intake.read_rows("packs.tsv", "key")["coded-guns"]
    row = {**was, "file": path.name, "bytes": str(len(data)), "sha256": sha256(data).hexdigest()}
    return {"packs.tsv": "\t".join(row.values()),
            "delivery.tsv": "\t".join(row[key] for key in ("volume", "file", "bytes", "sha256"))}


if __name__ == "__main__":
    folder, out = map(Path, sys.argv[1:])
    pack(folder, out)
    for table, row in rows(out).items():
        print(table, row, sep="\n")
