"""Run the gun workbench's two hand passes on the same GLES host as the gun solids."""
import json
from pathlib import Path
import sys

from mesa import Float, UInt, check, context, gl, program


def render(spec):
    context()
    march, down = (program(spec["vertex"], spec[name]) for name in ("march", "down"))
    w, h, ss, length = (spec[k] for k in ("w", "h", "ss", "length"))
    tex, fb = 0x0DE1, 0x8D40
    textures, targets = (UInt * 3)(), (UInt * 2)()
    gl.glGenTextures(3, textures)
    gl.glGenFramebuffers(2, targets)
    for i, (width, height) in enumerate(((length, 1), (ss*w, ss*h), (w, h))):
        gl.glBindTexture(tex, textures[i])
        gl.glTexStorage2D(tex, 1, 0x8814, width, height)
        for mode in (0x2800, 0x2801):
            gl.glTexParameteri(tex, mode, 0x2600)
        if i:
            gl.glBindFramebuffer(fb, targets[i-1])
            gl.glFramebufferTexture2D(fb, 0x8CE0, tex, textures[i], 0)
            if gl.glCheckFramebufferStatus(fb) != 0x8CD5:
                raise RuntimeError("Incomplete wheel hand target")
    check()
    pixels = (Float * (w*h*4))()
    target = Path(sys.argv[1])
    size = w*h*16
    # A stopped writer may leave a short final exposure. Re-render just that one onwards.
    if target.is_file() and target.stat().st_size % size:
        with target.open("r+b") as previous:
            previous.truncate((target.stat().st_size // size) * size)
    for index, (data, light, region, steel) in enumerate(spec["hands"]):
        if target.is_file() and target.stat().st_size >= (index+1)*size:
            continue
        if index % 8 == 0:
            print("steel" if steel else "skin", index//2, file=sys.stderr, flush=True)
        gl.glBindTexture(tex, textures[0])
        gl.glTexSubImage2D(tex, 0, 0, 0, length, 1, 0x1908, 0x1406, (Float * len(data))(*data))
        for i, shader in enumerate((march, down)):
            gl.glUseProgram(shader)
            gl.glBindFramebuffer(fb, targets[i])
            gl.glBindTexture(tex, textures[i])
            for name, values in ((b"K", light), (b"M", spec["metal"])):
                gl.glUniform1fv(gl.glGetUniformLocation(shader, name), len(values), (Float * len(values))(*values))
            if not i:
                gl.glViewport(0, 0, ss*w, ss*h)
                gl.glUniform1i(gl.glGetUniformLocation(march, b"count"), 1)
                gl.glClearColor(Float(0), Float(0), Float(-999), Float(0))
                gl.glClear(0x4000)
                gl.glEnable(0x0C11)
                x, y, r, b = region
                gl.glScissor(ss*x, ss*y, ss*max(0, r-x), ss*max(0, b-y))
            else:
                gl.glViewport(0, 0, w, h)
                gl.glUniform1f(gl.glGetUniformLocation(down, b"metal"), Float(steel))
            gl.glDrawArrays(4, 0, 3)
            gl.glDisable(0x0C11)
            check()
        gl.glReadPixels(0, 0, w, h, 0x1908, 0x1406, pixels)
        check()
        with target.open("ab") as dest:
            dest.write(pixels)


if __name__ == "__main__":
    render(json.load(sys.stdin))
