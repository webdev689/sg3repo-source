"""Rebuild and inspect the two bridge fits without checking in a mesh or requiring Pillow."""

from hashlib import sha256
from math import cos, hypot, radians, sin
import unittest

if __package__:
    from . import art, bake_conquest_bridge as bridge
else:
    import art
    import bake_conquest_bridge as bridge


# Dimensions and tie order from the Keel Yard 1.0 textures used in WebGPU 2.1.
# The actual atlas is baked on the art runner and checked against the original PNG.
SIZES = {
    (256, 256): "ceiling deck wall",
    (128, 128): "hull hullA paint paintDark plate",
    (64, 64): "black brushed copper darkGlass edge mark rib rubber seam service tread trim grate rail",
    (32, 32): "caution",
    (8, 8): "litAmber litBlue litDim litWhite litRed",
    (11, 7): "label_01_ivory label_02_ivory label_03_ivory label_04_ivory",
    (41, 7): "label_AIRLOCK_rubber",
}
ATLAS = bridge.layout({name: size for size, names in SIZES.items() for name in names.split()})
SEALED = "f37c09265c35b3a62777530eb82e366dff54183c289b47122cb824bfa9ce0d63"
ORIGINAL_ATLAS = "58b924b0acd1a99540a19d180bd83bc7cae6debfee980eeffa750cbb4f4d1750"


def aperture(points):
    """Clip a triangle against the 3 m wide passage above the floor, including angled edges."""
    for axis, sign, limit in ((2, 1, 5.2), (1, 1, .04), (1, -1, -3.15), (0, 1, -1.4999), (0, -1, -1.4999)):
        clipped = []
        for i, vertex in enumerate(points):
            prev = points[i-1]
            a, b = sign*prev[axis]-limit, sign*vertex[axis]-limit
            if (a > 0) != (b > 0):
                clipped.append(tuple(p + a/(a-b)*(v-p) for p, v in zip(prev, vertex)))
            if b > 0:
                clipped.append(vertex)
        if not clipped:
            return False
        points = clipped
    return True


class BridgeGeometryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sealed = bridge.mesh(ATLAS, connected=False)
        cls.ship = bridge.mesh(ATLAS, connected=True)

    def test_reference_mesh_and_live_art(self):
        self.assertEqual(bridge.PACK.size, 48)
        self.assertEqual(len(self.sealed), 32358*3*48)
        self.assertEqual(sha256(self.sealed).hexdigest(), SEALED)
        files = {key: (sha, size) for key, _, sha, size in art.table(art.TABLE.read_text())}
        self.assertEqual(files["mission/keel/bridge-atlas"], (ORIGINAL_ATLAS, 225360))
        self.assertEqual(files["mission/keel/bridge"], (sha256(self.ship).hexdigest(), len(self.ship)))
        self.assertNotEqual(self.ship, self.sealed)

    def test_the_joined_ship_keeps_the_r1_deck_windows_portal_and_glass(self):
        # Before the first station, all geometry matches the R1 open ship.
        self.assertEqual(sha256(self.ship[:3724704]).hexdigest(),
                         "2c647d9e262089dcd689c57e63edcfa8df0f753defe878c4d802c68163bf7d7a")
        glass = [v for v in bridge.PACK.iter_unpack(self.ship) if v[8] == 10]
        self.assertEqual(len(glass), 6)
        for x, y, z, _, _, _, u, v, *_ in glass:
            self.assertAlmostEqual(y, 1.03)
            self.assertAlmostEqual(x, (u-.5)*2.6)
            self.assertAlmostEqual(z, (v-.5)*1.625)

    def test_four_window_pads_face_the_walkway_under_their_own_emitters(self):
        # Inspect the shipped vertices, including UVs. A mirrored floor tag swaps 01 to 10.
        stations = self.ship[3724704:]
        for number, bearing in enumerate((-72, -36, 36, 72), 1):
            piece = bridge.Geometry(ATLAS)
            bridge.transmat(piece, bearing, number, True)
            self.assertTrue(stations.startswith(piece.data))
            stations = stations[len(piece.data):]
            s, c = sin(radians(bearing)), cos(radians(bearing))
            ring, source, tags = [], [], []
            for x, y, z, _, _, _, u, v, glow, *_ in bridge.PACK.iter_unpack(piece.data):
                self.assertTrue(y < .061 or y >= 4.06, "keep the glazing clear from sill to header")
                # Local right and out from the table, in metres.
                local = (x*c + z*s, x*s - z*c)
                if abs(y-.046) < 1e-5 and glow == 1:
                    ring.append(local)
                if abs(y-4.071) < 1e-5 and glow == 1:
                    source.append(local)
                if abs(glow-.34) < 1e-5:
                    tags.append((y, *local, u*bridge.SIZE, v*bridge.SIZE))
            self.assertEqual(len(ring), 20*6)
            self.assertTrue(source)
            for points, rim in ((ring, .618), (source, .178)):
                for right, out in points:
                    self.assertLessEqual(hypot(right, out-4.75), rim+1e-5)
            self.assertEqual(len(tags), 12)
            left, top, width, height = ATLAS['label_%02d_ivory' % number]
            for y, right, out, u, v in tags:
                self.assertIn(u, (left, left+width))
                self.assertIn(v, (top, top+height))
                if y < 1:
                    self.assertEqual(right > 0, u == left+width)
                    self.assertEqual(out > 4.75-.943, v == top)
        self.assertEqual(stations, b'', "no old aft stations left behind")

    def test_open_walkway_and_flush_join_with_the_existing_passage(self):
        seam = set()
        points = bridge.PACK.iter_unpack(self.ship)
        for tri in zip(points, points, points, strict=True):
            if max(v[2] for v in tri) < 5.2:
                continue
            self.assertFalse(aperture([v[:3] for v in tri]), tri)
            if all(v[1] == 0 for v in tri):
                # The passage starts at z = -5 relative to a bridge centred at -11.8.
                for x, _, z, *_ in tri:
                    if abs(x) < 1.5:
                        self.assertLessEqual(z, 6.80001)
                        if z > 6.79:
                            self.assertAlmostEqual(z-11.8, -5, places=5)
                            seam.add(x)
        self.assertEqual(seam, {-1, 0, 1})


if __name__ == "__main__":
    unittest.main()
