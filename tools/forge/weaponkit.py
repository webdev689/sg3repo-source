"""The weapons' small kit: their looks registered by name, and the few mesh shapes the rifle, its sights and the blade
are built from (boxes, extruded and lofted outlines, rings along an axis).

A weapon's material is a forge material (materials.py): `look` registers it with its ramp and base step, `material`
gives the Blender material for it. Shapes are built in a weapon's own working space and are plain closed meshes, every
face turned outward; a mesh names one material, so each piece of a weapon is its own object.

A plate shades smooth with its hard edges split (`SHARP`), its flats flat; a turned or swept body made `smooth` shades
smooth whole. A `bevel` rounds a piece's hard edges (past `BEVEL`) in the mesh itself, so every picture and the hand
check see the same rounded part. A look's `finish` dresses it as a gun's metal or stock is (materials.py `FINISH`)."""
import math

import materials

SHARP = 40.0   # degrees: faces meeting more sharply keep a hard edge; a bevel's steps (30 at most) shade as one curve
BEVEL = 30.0   # degrees: a `bevel` rounds the edges whose faces meet more sharply than this


def look(name, ramp, step, rough=0.55, metal=0.0, glow=False, hole=False, tone=None, finish=None):
    """Register material `name` on `ramp` at base `step` (a glow is light of its own; a hole is see-through; `tone`
    what the page may recolour it as, strips.py `TONES`; `finish` a gun's, which sets how it takes the light and
    grades it on a gun's curve; a part with none, a glass, is graded as rendered)."""
    materials.add(name, materials.Look(ramp, step, rough=rough, metal=metal, spec=0.5, tone=tone, glow=glow,
                                       hole=hole, finish=finish, curve='gun' if finish else None))


def finish_of(metal, glow=False):
    """A gun part's finish by its look: a light none, a metal the steel's, the rest the stock's."""
    return None if glow else 'steel' if metal > 0.2 else 'stock'


def material(name):
    """The Blender material of registered look `name`, made the first time it is asked for."""
    import bpy
    return bpy.data.materials.get(name) or materials.principled(name)


def mesh(name, verts, faces, mat, bevel=0.0, chamfer=(), smooth=False):
    """A closed mesh object of material `mat` (a look's name) from points and faces, every face turned outward, its hard
    edges rounded `bevel` metres (two steps), shading smooth but for its hard edges, or `smooth` whole. Each of
    `chamfer`, (width, pick),
    first cuts the edges `pick(edge)` holds flat that wide (a bmesh edge: a machined chamfer along a receiver's top)."""
    import bmesh
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(f) for f in faces])
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for width, pick in chamfer:
        cut = [e for e in bm.edges if e.is_manifold and pick(e)]
        bmesh.ops.bevel(bm, geom=cut, offset=width, segments=1, affect='EDGES', clamp_overlap=True)
        bm.normal_update()
    if bevel > 0.0:
        hard = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0.0) > math.radians(BEVEL)]
        bmesh.ops.bevel(bm, geom=hard, offset=bevel, segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    if not smooth:
        me.set_sharp_from_angle(angle=math.radians(SHARP))
    me.materials.append(material(mat))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def loft(name, rings, mat, caps=(True, True), bevel=0.0, chamfer=(), smooth=False):
    """A solid through closed rings of points, each ring the same count, in order; capped at either end."""
    n = len(rings[0])
    verts = [tuple(p) for ring in rings for p in ring]
    faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
             for k in range(len(rings) - 1) for i in range(n)]
    if caps[0]:
        faces.append(tuple(range(n))[::-1])
    if caps[1]:
        faces.append(tuple((len(rings) - 1) * n + i for i in range(n)))
    return mesh(name, verts, faces, mat, bevel, chamfer, smooth)


def prism(name, outline, a, b, mat, axis=1, bevel=0.0, chamfer=(), smooth=False):
    """A 2D `outline` (its points across the axis, in order) run from `a` to `b` along `axis` (0 x, 1 y, 2 z)."""
    others = [k for k in range(3) if k != axis]
    rings = []
    for t in (a, b):
        ring = []
        for u, v in outline:
            p = [0.0, 0.0, 0.0]
            p[axis], p[others[0]], p[others[1]] = t, u, v
            ring.append(p)
        rings.append(ring)
    return loft(name, rings, mat, bevel=bevel, chamfer=chamfer, smooth=smooth)


def sweep(name, path, section, mat, up=(0.0, 0.0, 1.0), bevel=0.0, smooth=False):
    """A `section` (its points (across, up) about the path, in order) swept along `path` (points in order), turned
    with the path as it bends: a bent bar, a loop, a wire wound in a coil."""
    import numpy as np
    P = np.asarray(path, dtype=np.float64)
    rings, u = [], np.asarray(up, dtype=np.float64)
    for i, c in enumerate(P):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        t /= np.linalg.norm(t)
        u = u - t * (u @ t)   # carried on square to the path, so the section never twists
        u /= np.linalg.norm(u)
        a = np.cross(u, t)
        rings.append([c + a * x + u * y for x, y in section])
    return loft(name, rings, mat, bevel=bevel, smooth=smooth)


def box(name, lo, hi, mat, bevel=0.0):
    """An axis-aligned box between corners `lo` and `hi`."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    return prism(name, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y0, y1, mat, axis=1, bevel=bevel)


def chamfered(w, h, c):
    """A rectangle `w` wide and `h` tall about its middle, its corners cut `c`: an octagon, in order."""
    x, z = w / 2, h / 2
    return [(-x + c, -z), (x - c, -z), (x, -z + c), (x, z - c), (x - c, z), (-x + c, z), (-x, z - c), (-x, -z + c)]


def circle(r, n, at=(0.0, 0.0)):
    """`n` points round a circle of radius `r` about `at`, in order."""
    return [(at[0] + r * math.cos(2 * math.pi * i / n), at[1] + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def ring(name, y0, y1, r_out, r_in, mat, at=(0.0, 0.0), n=20, bevel=0.0, smooth=False):
    """A ring about the y axis through `at` (x, z) from `y0` to `y1`: a washer `r_in` to `r_out`, or a disc if
    `r_in` is 0."""
    if r_in <= 0.0:
        return prism(name, circle(r_out, n, at), y0, y1, mat, bevel=bevel, smooth=smooth)
    verts, faces = [], []
    for y in (y0, y1):
        for r in (r_out, r_in):
            verts += [(x, y, z) for x, z in circle(r, n, at)]
    o0, i0, o1, i1 = 0, n, 2 * n, 3 * n
    for i in range(n):
        j = (i + 1) % n
        faces += [(o0 + i, o0 + j, o1 + j, o1 + i), (i0 + j, i0 + i, i1 + i, i1 + j),
                  (o0 + j, o0 + i, i0 + i, i0 + j), (o1 + i, o1 + j, i1 + j, i1 + i)]
    return mesh(name, verts, faces, mat, bevel, smooth=smooth)


def transform(obs, m):
    """Each object's mesh moved by 4x4 `m` (rows, or a matrix), its placing left alone."""
    from mathx import Matrix
    M = m if isinstance(m, Matrix) else Matrix(m)
    for ob in obs:
        ob.data.transform(M)
        ob.data.update()
    return obs
