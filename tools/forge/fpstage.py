"""The first-person eye: a perspective camera over Stargrim's design screen, its lights, a held part's place before it,
and the raster that reads each pixel's triangle and depth from the same meshes.

Camera space: +X right, +Y forward (away from the eye), +Z up. A point at depth y lands on the screen at
u = CX + focal * x / y, v = CY - focal * z / y (pixels, v down, square). The eye renders a canvas: the screen with
ROOM past its left, top, right and bottom, so a picture the page sways, lifts or kicks runs on past the screen's
edge."""
import math

import numpy as np

SCREEN = (320, 200)   # Stargrim's design screen: the first-person pictures are drawn for it, a texel to a pixel
W, H = SCREEN
CX, CY = W / 2, H / 2
ROOM = (96, 112, 96, 16)   # pixels of the canvas past the screen's left, top, right and bottom
OX, OY = ROOM[0], ROOM[1]   # the screen's top left on the canvas
RW, RH = W + ROOM[0] + ROOM[2], H + ROOM[1] + ROOM[3]
NEAR = 0.02   # metres: nearer than this nothing is drawn
CLIP = 1.5 * NEAR   # a mesh is cut this near the eye before it is drawn, so the render and the raster agree


def ray(u, v, S):
    """The way from the eye through screen point (u, v)."""
    d = np.array([(u - CX) / S['focal'], 1.0, -(v - CY) / S['focal']])
    return d / np.linalg.norm(d)


def unproject(u, v, depth, S):
    """The camera-space point at `depth` that lands on screen point (u, v)."""
    return np.array([(u - CX) * depth / S['focal'], depth, -(v - CY) * depth / S['focal']])


def pose_matrix(p, S, length):
    """A part's place before the eye: its root at screen point `base` and `depth`, its far end on screen point `tip`
    (`length` up its +Z), turned `roll` degrees about its axis from its +X square to the line of sight. Gives the 4 x 4
    part-to-camera matrix and how far the far end falls short of its screen point (metres)."""
    B = unproject(p['base'][0], p['base'][1], p['depth'], S)
    r = ray(p['tip'][0], p['tip'][1], S)
    rb = float(r @ B)
    disc = rb * rb - float(B @ B) + length * length
    short = 0.0
    if disc < 0:   # the far end cannot reach the ray: aimed at its nearest point
        short = math.sqrt(-disc)
        disc = 0.0
    d = r * (rb + math.sqrt(disc)) - B
    d /= max(np.linalg.norm(d), 1e-9)
    view = B + d * length * 0.5
    view /= np.linalg.norm(view)
    w = np.cross(d, view)
    if np.linalg.norm(w) < 1e-6:
        w = np.cross(d, np.array([0.0, 0.0, 1.0]))
    w /= np.linalg.norm(w)
    a = math.radians(p.get('roll', 0.0))
    w = w * math.cos(a) + np.cross(d, w) * math.sin(a)
    M = np.eye(4)
    M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = w, np.cross(d, w), d, B
    return M, short


def project(P, S):
    """Camera-space points to canvas (u, v) and depth."""
    y = np.maximum(P[:, 1], 1e-6)
    return OX + CX + S['focal'] * P[:, 0] / y, OY + CY - S['focal'] * P[:, 2] / y, P[:, 1]


def clip(v, tris, depth, near=CLIP):
    """Mesh `v`, `tris` cut where it comes nearer the eye than `near` (`depth`: each vertex's), as the camera cuts it:
    a triangle wholly nearer is dropped, one across the cut is cut along it, each kept piece wound as it was. Gives
    the vertices (the cut's own after the mesh's) and triangles."""
    v, tris, depth = np.asarray(v, dtype=np.float64), np.asarray(tris), np.asarray(depth, dtype=np.float64)
    far = depth[tris] >= near
    count = far.sum(axis=1)
    if count.min() == 3:
        return v, tris
    keep, pieces, extra = [tris[count == 3]], [], [v]
    at = len(v)

    def cut(a, b):   # where each edge a-b crosses the cut, as new vertices
        nonlocal at
        k = ((near - depth[a]) / (depth[b] - depth[a]))[:, None]
        extra.append(v[a] + (v[b] - v[a]) * k)
        at += len(a)
        return np.arange(at - len(a), at)
    for n in (1, 2):
        t = tris[count == n]
        if not len(t):
            continue
        odd = far[count == n] if n == 1 else ~far[count == n]   # the one vertex on its own side
        roll = np.argmax(odd, axis=1)
        t = np.stack([t[np.arange(len(t)), (roll + i) % 3] for i in range(3)], axis=1)   # it first, winding kept
        a, b, c = t[:, 0], t[:, 1], t[:, 2]
        ab, ac = cut(a, b), cut(a, c)
        pieces += [np.stack([a, ab, ac], axis=1)] if n == 1 else [np.stack([ab, b, c], axis=1),
                                                                  np.stack([ab, c, ac], axis=1)]
    return np.concatenate(extra), np.concatenate(keep + pieces).astype(tris.dtype)


def raster(u, v, depth, tris):
    """Each canvas pixel's nearest triangle over its centre (-1 none) and its depth there (inf none), as Cycles
    samples a pixel at one point. A triangle reaching nearer than NEAR is left out."""
    index = np.nonzero(depth[tris].min(axis=1) > NEAR)[0]
    img, z = np.full(RW * RH, -1, dtype=np.int32), np.full(RW * RH, np.inf)
    if not len(index):
        return img.reshape(RH, RW), z.reshape(RH, RW)
    U, V, Z = u[tris[index]], v[tris[index]], depth[tris[index]]
    x0 = np.maximum(np.ceil(U.min(axis=1) - 0.5), 0).astype(np.int64)
    x1 = np.minimum(np.floor(U.max(axis=1) - 0.5), RW - 1).astype(np.int64)
    y0 = np.maximum(np.ceil(V.min(axis=1) - 0.5), 0).astype(np.int64)
    y1 = np.minimum(np.floor(V.max(axis=1) - 0.5), RH - 1).astype(np.int64)
    nx, ny = x1 - x0 + 1, y1 - y0 + 1
    on = (nx > 0) & (ny > 0)
    U, V, Z, index, x0, y0, nx, ny = U[on], V[on], Z[on], index[on], x0[on], y0[on], nx[on], ny[on]
    count = nx * ny
    t = np.repeat(np.arange(len(count)), count)
    k = np.arange(count.sum()) - np.repeat(np.cumsum(count) - count, count)
    ix, iy = x0[t] + k % nx[t], y0[t] + k // nx[t]
    px, py = ix + 0.5, iy + 0.5
    ax, ay, bx, by, qx, qy = U[t, 0], V[t, 0], U[t, 1], V[t, 1], U[t, 2], V[t, 2]
    area = (bx - ax) * (qy - ay) - (qx - ax) * (by - ay)
    w0 = (bx - px) * (qy - py) - (qx - px) * (by - py)
    w1 = (qx - px) * (ay - py) - (ax - px) * (qy - py)
    w2 = (ax - px) * (by - py) - (bx - px) * (ay - py)
    s = np.sign(area)
    inside = (area != 0) & (w0 * s >= 0) & (w1 * s >= 0) & (w2 * s >= 0)
    t, ix, iy = t[inside], ix[inside], iy[inside]
    # nearness, 1 / depth, laid across the triangle as the screen sees it
    near = (w0[inside] / Z[t, 0] + w1[inside] / Z[t, 1] + w2[inside] / Z[t, 2]) / area[inside]
    order = np.argsort(near, kind='stable')
    at = (iy * RW + ix)[order]
    img[at], z[at] = index[t[order]], 1.0 / near[order]
    return img.reshape(RH, RW), z.reshape(RH, RW)


def setup(samples=64, threads=2):
    """The scene: Cycles at one sample point a pixel, the eye's camera at the origin looking up +Y, a lamp by it and
    a sun."""
    import bpy
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.seed = 7
    sc.cycles.filter_width = 0.01   # one point a pixel: hard edges
    sc.cycles.max_bounces = 4
    sc.render.film_transparent = True
    sc.render.use_persistent_data = True
    sc.render.threads_mode, sc.render.threads = 'FIXED', threads
    sc.render.resolution_x, sc.render.resolution_y = RW, RH
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    world = bpy.data.worlds.new('world')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.08, 0.08, 0.08, 1)
    sc.world = world
    cam_data = bpy.data.cameras.new('eye')
    cam_data.type = 'PERSP'
    cam_data.sensor_fit = 'HORIZONTAL'
    cam_data.sensor_width = 36.0
    cam_data.clip_start = NEAR
    cam_data.clip_end = 100.0
    cam = bpy.data.objects.new('eye', cam_data)
    sc.collection.objects.link(cam)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.camera = cam
    lamp = bpy.data.lights.new('lamp', 'POINT')
    lamp.shadow_soft_size = 0.0
    sc.collection.objects.link(bpy.data.objects.new('lamp', lamp))
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.angle = 0.05
    sc.collection.objects.link(bpy.data.objects.new('sun', sun))
    return cam


def aim(focal):
    """The camera's lens for `focal` pixels across the canvas, shifted so the eye's middle lands on the screen's."""
    import bpy
    cam = bpy.context.scene.camera.data
    cam.lens = focal * 36.0 / RW
    cam.shift_x = -((OX + CX) - RW / 2) / RW
    cam.shift_y = ((OY + CY) - RH / 2) / RW


def set_lights(light):
    """The lights of a hold: a point lamp of power P by the eye, a sun of strength E toward its way, the world W, set
    so P / (4 pi d^2), E / 4 pi and W / 4 pi^2 keep their ratios; and the view's exposure."""
    import bpy
    from mathutils import Vector
    ob = bpy.data.objects['lamp']
    ob.location = light['lamp'][:3]
    ob.data.energy = light['lamp'][3]
    sun = light.get('sun', [0.0, 0.0, -1.0, 0.0])
    so = bpy.data.objects['sun']
    so.rotation_euler = Vector(sun[:3]).to_track_quat('-Z', 'Y').to_euler()
    so.data.energy = sun[3] / (4 * math.pi)
    world = bpy.context.scene.world.node_tree.nodes['Background'].inputs['Strength']
    world.default_value = light['world'] / (4 * math.pi ** 2)
    bpy.context.scene.view_settings.exposure = light.get('exposure', 0.0)
