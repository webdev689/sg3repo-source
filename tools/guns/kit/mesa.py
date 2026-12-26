"""Optional offscreen GLES 3 host for the exact same shaders and render targets as bake.html."""
import ctypes as c
import json
import os
import sys

os.environ.setdefault("EGL_PLATFORM", "surfaceless")
os.environ.setdefault("LIBGL_ALWAYS_SOFTWARE", "1")
os.environ.setdefault("LP_NUM_THREADS", "4")
egl = c.CDLL("libEGL.so.1")
gl = c.CDLL("libGLESv2.so.2")
Int, UInt, Ptr, Float = c.c_int, c.c_uint, c.c_void_p, c.c_float


def ptr(fn, *args):
    fn.restype = Ptr
    result = fn(*args)
    if not result:
        raise RuntimeError((fn.__name__, hex(egl.eglGetError())))
    return Ptr(result)


def ints(*values):
    return (Int * len(values))(*values)


def context():
    display = ptr(egl.eglGetDisplay, None)
    if not egl.eglInitialize(display, None, None):
        raise RuntimeError(("eglInitialize", hex(egl.eglGetError())))
    egl.eglBindAPI(0x30A0) # EGL_OPENGL_ES_API
    cfg, count = Ptr(), Int()
    # EGL_SURFACE_TYPE = PBUFFER_BIT, RENDERABLE_TYPE = OPENGL_ES3_BIT
    attrs = ints(0x3033, 1, 0x3040, 0x40, 0x3038)
    if not egl.eglChooseConfig(display, attrs, c.byref(cfg), 1, c.byref(count)) or not count.value:
        raise RuntimeError("EGL 3 pbuffer unavailable")
    ctx = ptr(egl.eglCreateContext, display, cfg, None, ints(0x3098, 3, 0x3038))
    surface = ptr(egl.eglCreatePbufferSurface, display, cfg, ints(0x3057, 1, 0x3056, 1, 0x3038))
    if not egl.eglMakeCurrent(display, surface, surface, ctx):
        raise RuntimeError("Could not make current")


def check():
    err = gl.glGetError()
    if err:
        raise RuntimeError(f"GLES returned {err:#x}")


def program(vs, fs):
    prog = gl.glCreateProgram()
    status, log = Int(), c.create_string_buffer(10000)
    for kind, source in [(0x8B31, vs), (0x8B30, fs)]:
        shader = gl.glCreateShader(kind)
        text = c.c_char_p(source.encode("utf8"))
        gl.glShaderSource(shader, 1, c.byref(text), None)
        gl.glCompileShader(shader)
        gl.glGetShaderiv(shader, 0x8B81, c.byref(status))
        if not status.value:
            gl.glGetShaderInfoLog(shader, len(log), None, log)
            raise RuntimeError(log.value.decode())
        gl.glAttachShader(prog, shader)
    gl.glLinkProgram(prog)
    gl.glGetProgramiv(prog, 0x8B82, c.byref(status))
    if not status.value:
        gl.glGetProgramInfoLog(prog, len(log), None, log)
        raise RuntimeError(log.value.decode())
    gl.glUseProgram(prog)
    check()
    return prog


def draw(vs, fs, width, height, poses):
    context()
    prog = program(vs, fs)
    target, texture, rgba32f = 0x8D40, 0x0DE1, 0x8814
    frame, textures = UInt(), (UInt * 3)()
    attachments = ints(0x8CE0, 0x8CE1, 0x8CE2)
    gl.glGenFramebuffers(1, c.byref(frame))
    gl.glBindFramebuffer(target, frame)
    gl.glGenTextures(3, textures)
    for att, tex in zip(attachments, textures):
        gl.glBindTexture(texture, tex)
        gl.glTexStorage2D(texture, 1, rgba32f, width, height)
        gl.glFramebufferTexture2D(target, att, texture, tex, 0)
    gl.glDrawBuffers(3, attachments)
    if gl.glCheckFramebufferStatus(target) != 0x8CD5:
        raise RuntimeError("Incomplete RGBA32F framebuffer")
    pixels = (Float * (width * height * 4))()
    gl.glViewport(0, 0, width, height)
    for pose in poses:
        for name, values in pose.items():
            loc = gl.glGetUniformLocation(prog, name.encode("ascii"))
            args = (Float * len(values))(*values)
            if len(values) == 9:
                gl.glUniformMatrix3fv(loc, 1, 0, args)
            else:
                getattr(gl, f"glUniform{len(values)}fv")(loc, 1, args)
        check()
        gl.glDrawArrays(4, 0, 3)
        check()
        for att in attachments:
            gl.glReadBuffer(att)
            gl.glReadPixels(0, 0, width, height, 0x1908, 0x1406, pixels)
            check()
            sys.stdout.buffer.write(pixels)
        sys.stdout.buffer.flush()


if __name__ == "__main__":
    draw(**json.load(sys.stdin))
