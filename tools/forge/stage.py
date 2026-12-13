"""The forge's stage: camera, lights, render settings, and reading a render back as hard-edged RGBA rows.

The lights ride the camera, so every view is lit alike: from the front and a little above, each form brightest in its
middle and as bright on its left as on its right. The camera is orthographic at a fixed pixels-per-metre, so a body
is one size in every view and move. A move's frames are drawn on a work frame (`resize`) and cut to their box."""
import math
import os
import sys

import bpy
import numpy as np
from mathx import Vector

BASE_PX_PER_M = 62.0   # the figure stands about 112 px tall, before a body's own scale
PX_PER_M = BASE_PX_PER_M
ELEVATION = 8.0      # degrees the camera looks down
WORK_W, WORK_H = 220, 190
ROOT_PX = (WORK_W // 2, WORK_H - 12)   # where the ground under the body lands in a work render
# the lights, each (the way it shines toward, its strength), and the ambient's strength
LIGHT = {'key': [0.2, 1.0, -0.8, 5.0], 'fill': [-1.0, 0.6, -0.2, 0.5], 'top': [0.1, 0.2, -1.0, 1.2], 'world': 1.0}
WORLD_COLOUR = (0.07, 0.07, 0.08, 1)


def setup(samples=64, threads=2):
    """The scene set for the forge's renders, `threads` of the machine's cores at work."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.seed = 7
    sc.cycles.filter_width = 0.01      # one point a pixel: edges stay jagged and crisp
    sc.cycles.max_bounces = 4
    sc.render.film_transparent = True
    sc.render.use_persistent_data = True   # the scene kept between frames: only what moved is synced again
    sc.render.threads_mode, sc.render.threads = 'FIXED', threads
    sc.render.resolution_x = WORK_W
    sc.render.resolution_y = WORK_H
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    world = bpy.data.worlds.new('world')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = WORLD_COLOUR
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = LIGHT['world']
    sc.world = world

    cam_data = bpy.data.cameras.new('cam')
    cam_data.type = 'ORTHO'
    cam = bpy.data.objects.new('cam', cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    aim(cam)

    def sun(name, toward, energy, angle=0.05):
        ld = bpy.data.lights.new(name, 'SUN')
        ld.energy = energy
        ld.angle = angle
        ob = bpy.data.objects.new(name, ld)
        sc.collection.objects.link(ob)
        ob.rotation_euler = Vector(toward).to_track_quat('-Z', 'Y').to_euler()
        return ob
    # the key from the viewer's upper left, a cool fill from the right, a faint top light for the crown
    for name in ('key', 'fill', 'top'):
        sun(name, LIGHT[name][:3], LIGHT[name][3])
    return cam


def aim(cam):
    """Lay the camera so the ground under the body lands on ROOT_PX, at PX_PER_M and looking down ELEVATION."""
    cam.data.ortho_scale = max(WORK_W, WORK_H) / PX_PER_M
    e = math.radians(ELEVATION)
    cam.rotation_euler = (math.pi / 2 - e, 0, 0)
    up = Vector((0, math.sin(e), math.cos(e)))
    fwd = Vector((0, math.cos(e), -math.sin(e)))
    rx, ry = ROOT_PX
    centre = up * ((ry - WORK_H / 2) / PX_PER_M) - Vector((1, 0, 0)) * ((rx - WORK_W / 2) / PX_PER_M)
    cam.location = centre - fwd * 12


def resize(w, h, below=12):
    """A work frame of `w` x `h` at the same scale: room for a body fallen its length along the ground or a weapon
    raised overhead. `below`: the rows under the ground, room for what lies on it nearer the eye."""
    global WORK_W, WORK_H, ROOT_PX
    WORK_W, WORK_H = w, h
    ROOT_PX = (w // 2, h - below)
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = w, h
    aim(sc.camera)


# the brightest a pixel lit by the world alone, with no lamp, is drawn: a lost light leaves its shape flat at the
# world's 19 (or black); the darkest lit strip the forge draws still reaches past it
WORLD_ONLY = 24


def unlit(out):
    """Whether a render drew pixels but no lamp lit any of them: its colour no brighter than the world alone draws."""
    on = out[..., 3] > 0
    return bool(on.any()) and int(out[..., :3][on].max()) <= WORLD_ONLY


def render_rgba(tmp_path):
    """Render the scene; return (h, w, 4) uint8 rows top first, alpha cut hard at one half. A frame drawn with no
    light is drawn again with the scene synced whole, and the rest of the process renders without persistent data."""
    out = _render_rgba(tmp_path)
    sc = bpy.context.scene
    if unlit(out) and sc.render.use_persistent_data:
        # a long run's kept scene can lose its light under load, and then every frame after it is black with its
        # shape whole: only a scene synced from nothing has it back
        sc.render.use_persistent_data = False
        again = _render_rgba(tmp_path)
        if not unlit(again):
            print(f'stage: a frame drawn without light, drawn again with the scene synced whole ({tmp_path})',
                  file=sys.stderr, flush=True)
            return again
        sc.render.use_persistent_data = True   # black synced whole too: the frame's own, and the scene was sound
    return out


def _render_rgba(tmp_path):
    sc = bpy.context.scene
    sc.render.filepath = tmp_path
    sys.stdout.flush()
    kept, null = os.dup(1), os.open(os.devnull, os.O_WRONLY)
    os.dup2(null, 1)   # Blender's line for each frame it writes kept off the run's output
    try:
        bpy.ops.render.render(write_still=True)
    finally:
        os.dup2(kept, 1)
        os.close(kept)
        os.close(null)
    img = bpy.data.images.load(tmp_path, check_existing=False)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1]
    bpy.data.images.remove(img)
    a = px[..., 3]
    rgb = px[..., :3]   # a saved PNG holds straight alpha
    out = np.zeros((h, w, 4), dtype=np.uint8)
    on = a >= 0.5
    out[..., :3] = np.clip(np.round(rgb * 255), 0, 255).astype(np.uint8)
    out[..., 3] = np.where(on, 255, 0)
    out[~on, :3] = 0
    return out
