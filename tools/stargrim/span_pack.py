"""Cells of straight-alpha pixels kept as inked runs over one dictionary of colours, as `spans.ts` reads them."""

import re
import struct
import zlib

INK = re.compile(b"[^\x00]+")


def spans(frame):
    """Each inked run of a cell: its first pixel and its colours."""
    return [(run.start(), frame[4 * run.start():4 * run.end()]) for run in INK.finditer(frame[3::4])]


def pack(cells, extra=b""):
    """DOR2 followed by a little-endian span index and deduplicated RGBA dictionary.

    Cell addresses count pairs of words. Each pair holds a pixel offset and length,
    then the RGBA word index. The last address marks the end of the final cell.
    """
    table, refs, pixels, lookup = bytearray(), bytearray(), bytearray(), {}
    for cell in cells:
        table.extend(struct.pack("<I", len(refs)//8))
        for lo, chunk in cell:
            if len(chunk) > 65535 * 4:
                raise ValueError("invalid Dorset frame")
            offset = lookup.get(chunk)
            if offset is None:
                offset = len(pixels)//4
                pixels.extend(chunk)
                lookup[chunk] = offset
            refs.extend(struct.pack("<HHI", lo, len(chunk)//4, offset))
    count = len(table)//4
    table.extend(struct.pack("<I", len(refs)//8))
    return zlib.compress(b"DOR2" + struct.pack("<II", count, len(extra)) + extra + table + refs + pixels, 6)
