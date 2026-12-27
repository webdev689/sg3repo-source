"""The guns' pack put together offline."""
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

if __package__:
    from . import intake, pack_guns
else:
    import intake
    import pack_guns


class PackGunsTest(unittest.TestCase):
    def test_the_same_files_make_the_same_zip_and_intake_takes_the_rows_printed_for_it(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            made = []
            for drawn in (1_000_000_000, 1_700_000_000):
                folder = root / str(drawn)
                folder.mkdir()
                for name in pack_guns.FILES:
                    (folder / name).write_bytes(name.encode() * 99)
                    os.utime(folder / name, (drawn, drawn))
                made.append(folder / "Stargrim-Coded-Guns-R9.zip")
                pack_guns.pack(folder, made[-1])
            path = made[0]
            self.assertEqual(path.read_bytes(), made[1].read_bytes())
            with ZipFile(path) as archive:
                self.assertEqual({name: archive.read(name) for name in archive.namelist()},
                                 {name: name.encode() * 99 for name in pack_guns.FILES})
            with self.assertRaises(FileExistsError):
                pack_guns.pack(path.parent, path)

            pinned = pack_guns.rows(path)
            self.assertEqual([*pinned], ["packs.tsv", "delivery.tsv"])
            for table, row in pinned.items():
                header = (intake.HERE / table).read_text(encoding="utf-8").partition("\n")[0]
                (root / table).write_text(f"{header}\n{row}\n", encoding="utf-8")
            was = intake.read_rows("packs.tsv", "key")["coded-guns"]
            with patch.object(intake, "HERE", root):
                pack, volume = intake.read_rows("packs.tsv", "key"), intake.read_rows("delivery.tsv", "volume")
            row = pack["coded-guns"]
            intake.check_file(path, row)
            intake.check_file(path, volume[row["volume"]])
            self.assertEqual([row[key] for key in ("volume", "entry", "purpose")],
                             [was[key] for key in ("volume", "entry", "purpose")])


if __name__ == "__main__":
    unittest.main()
