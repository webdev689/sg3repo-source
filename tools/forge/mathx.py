"""Vectors, matrices and quaternions for the rig and the moves: Blender's own (`mathutils`) where Blender runs, else
this file's plain-Python twins of the few parts the rig uses, so the poses can be built and tested without Blender.
The twins follow Blender's conventions: matrices are lists of rows, a 4x4 times a 3-vector treats it as a point, Euler
angles are radians applied X, then Y, then Z, and a quaternion is (w, x, y, z)."""
import math

try:
    import bpy  # noqa: F401  Blender's own vectors load with Blender
    from mathutils import Euler, Matrix, Quaternion, Vector  # noqa: F401
    BLENDER = True
except ImportError:
    BLENDER = False

EPS = 1e-12


class _Vector:
    def __init__(self, seq=(0.0, 0.0, 0.0)):
        self._v = [float(a) for a in seq]

    def __len__(self):
        return len(self._v)

    def __iter__(self):
        return iter(self._v)

    def __getitem__(self, i):
        return self._v[i]

    def __setitem__(self, i, a):
        self._v[i] = float(a)

    def __repr__(self):
        return f'Vector({tuple(self._v)})'

    def _axis(i):
        return property(lambda self: self._v[i], lambda self, a: self.__setitem__(i, a))
    x, y, z, w = _axis(0), _axis(1), _axis(2), _axis(3)

    def __add__(self, o):
        return _Vector(a + b for a, b in zip(self._v, o))

    def __sub__(self, o):
        return _Vector(a - b for a, b in zip(self._v, o))

    def __radd__(self, o):   # sum() starts from 0
        return self.copy() if o == 0 else self + o

    def __neg__(self):
        return _Vector(-a for a in self._v)

    def __mul__(self, k):
        if isinstance(k, _Vector):
            return _Vector(a * b for a, b in zip(self._v, k))
        return _Vector(a * k for a in self._v)

    __rmul__ = __mul__

    def __truediv__(self, k):
        return _Vector(a / k for a in self._v)

    def __matmul__(self, o):
        return self.dot(o)

    def __eq__(self, o):
        return isinstance(o, _Vector) and self._v == o._v

    def copy(self):
        return _Vector(self._v)

    def dot(self, o):
        return sum(a * b for a, b in zip(self._v, o))

    def cross(self, o):
        a, b = self._v, list(o)
        return _Vector((a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]))

    @property
    def length(self):
        return math.sqrt(self.dot(self))

    @property
    def length_squared(self):
        return self.dot(self)

    def normalized(self):
        n = self.length
        return self / n if n > EPS else _Vector([0.0] * len(self))

    def normalize(self):
        self._v = list(self.normalized())

    def project(self, o):
        o = _Vector(o)
        d = o.dot(o)
        return o * (self.dot(o) / d) if d > EPS else _Vector([0.0] * len(self))

    def lerp(self, o, t):
        return self + (_Vector(o) - self) * t

    def angle(self, o):
        n = self.length * _Vector(o).length
        return math.acos(max(-1.0, min(1.0, self.dot(o) / n)))

    def rotation_difference(self, o):
        """The shortest turn taking this way onto `o`, as Blender gives it."""
        a, b = self.normalized(), _Vector(o).normalized()
        axis = a.cross(b)
        c = max(-1.0, min(1.0, a.dot(b)))
        if axis.length < 1e-6:
            if c > 0:
                return _Quaternion()
            side = _Vector((1, 0, 0)) if abs(a.x) < 0.9 else _Vector((0, 1, 0))
            return _Quaternion(a.cross(side).normalized(), math.pi)
        return _Quaternion(axis.normalized(), math.acos(c))


class _Matrix:
    def __init__(self, rows=None):
        self.rows = [[float(a) for a in r] for r in rows] if rows is not None else _Matrix.Identity(4).rows

    @staticmethod
    def Identity(n):
        return _Matrix([[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)])

    @staticmethod
    def Translation(v):
        m = _Matrix.Identity(4)
        for i, a in enumerate(list(v)[:3]):
            m.rows[i][3] = float(a)
        return m

    @staticmethod
    def Rotation(angle, size, axis):
        if isinstance(axis, str):
            axis = {'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}[axis]
        m = _Quaternion(_Vector(axis).normalized(), angle).to_matrix()
        return m.to_4x4() if size == 4 else m

    def __len__(self):
        return len(self.rows)

    def __iter__(self):
        return (_Vector(r) for r in self.rows)

    def __getitem__(self, i):
        return _Vector(self.rows[i])

    def __repr__(self):
        return f'Matrix({self.rows})'

    def copy(self):
        return _Matrix(self.rows)

    def __matmul__(self, o):
        n = len(self.rows)
        if isinstance(o, _Matrix):
            cols = list(zip(*o.rows))
            return _Matrix([[sum(a * b for a, b in zip(r, c)) for c in cols] for r in self.rows])
        v = list(o)
        if n == 4 and len(v) == 3:   # a point
            return _Vector(sum(a * b for a, b in zip(r, v + [1.0])) for r in self.rows[:3])
        return _Vector(sum(a * b for a, b in zip(r, v)) for r in self.rows)

    def transposed(self):
        return _Matrix(list(zip(*self.rows)))

    def to_3x3(self):
        return _Matrix([r[:3] for r in self.rows[:3]])

    def to_4x4(self):
        m = _Matrix.Identity(4)
        for i, r in enumerate(self.rows[:3]):
            m.rows[i][:len(r[:4])] = r[:4]
        return m

    def inverted(self):
        n = len(self.rows)
        a = [r[:] + [1.0 if i == j else 0.0 for j in range(n)] for i, r in enumerate(self.rows)]
        for c in range(n):
            p = max(range(c, n), key=lambda r: abs(a[r][c]))
            if abs(a[p][c]) < EPS:
                raise ValueError('matrix does not have an inverse')
            a[c], a[p] = a[p], a[c]
            k = a[c][c]
            a[c] = [x / k for x in a[c]]
            for r in range(n):
                if r != c and a[r][c]:
                    f = a[r][c]
                    a[r] = [x - f * y for x, y in zip(a[r], a[c])]
        return _Matrix([r[n:] for r in a])

    @property
    def translation(self):
        return _Vector(r[3] for r in self.rows[:3])

    @translation.setter
    def translation(self, v):
        for i, a in enumerate(list(v)[:3]):
            self.rows[i][3] = float(a)

    def to_quaternion(self):
        """The turn of the matrix's 3x3, its axes taken at unit length (Blender's way)."""
        cols = [_Vector(c).normalized() for c in zip(*[r[:3] for r in self.rows[:3]])]
        m = [[cols[j][i] for j in range(3)] for i in range(3)]
        tr = m[0][0] + m[1][1] + m[2][2]
        if tr > 0:
            s = 2.0 * math.sqrt(tr + 1.0)
            q = (0.25 * s, (m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s)
        elif m[0][0] > m[1][1] and m[0][0] > m[2][2]:
            s = 2.0 * math.sqrt(1.0 + m[0][0] - m[1][1] - m[2][2])
            q = ((m[2][1] - m[1][2]) / s, 0.25 * s, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s)
        elif m[1][1] > m[2][2]:
            s = 2.0 * math.sqrt(1.0 + m[1][1] - m[0][0] - m[2][2])
            q = ((m[0][2] - m[2][0]) / s, (m[0][1] + m[1][0]) / s, 0.25 * s, (m[1][2] + m[2][1]) / s)
        else:
            s = 2.0 * math.sqrt(1.0 + m[2][2] - m[0][0] - m[1][1])
            q = ((m[1][0] - m[0][1]) / s, (m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, 0.25 * s)
        q = _Quaternion(q).normalized()
        return -q if q.w < 0 else q


class _Quaternion:
    def __init__(self, seq=None, angle=None):
        if seq is None:
            self._q = [1.0, 0.0, 0.0, 0.0]
        elif angle is not None:
            ax = _Vector(seq)
            s = math.sin(angle / 2)
            self._q = [math.cos(angle / 2), ax.x * s, ax.y * s, ax.z * s]
        else:
            self._q = [float(a) for a in seq]

    def _part(i):
        return property(lambda self: self._q[i])
    w, x, y, z = _part(0), _part(1), _part(2), _part(3)

    def __iter__(self):
        return iter(self._q)

    def __len__(self):
        return 4

    def __getitem__(self, i):
        return self._q[i]

    def __repr__(self):
        return f'Quaternion({tuple(self._q)})'

    def __neg__(self):
        return _Quaternion(-a for a in self._q)

    def copy(self):
        return _Quaternion(self._q)

    def dot(self, o):
        return sum(a * b for a, b in zip(self._q, o))

    def normalized(self):
        n = math.sqrt(self.dot(self))
        return _Quaternion(a / n for a in self._q)

    def inverted(self):
        n = self.dot(self)
        return _Quaternion((self.w / n, -self.x / n, -self.y / n, -self.z / n))

    def __matmul__(self, o):
        if isinstance(o, _Quaternion):
            a, b = self._q, o._q
            return _Quaternion((a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
                                a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
                                a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
                                a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]))
        return self.to_matrix() @ _Vector(o)

    def to_matrix(self):
        w, x, y, z = self.normalized()._q
        return _Matrix([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                        [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                        [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])

    def slerp(self, o, t):
        """The turn a share `t` of the way to `o`, along the shorter way round."""
        a, b = self.normalized(), _Quaternion(o).normalized()
        c = a.dot(b)
        if c < 0:
            b, c = -b, -c
        if c > 0.9995:
            return _Quaternion(x + (y - x) * t for x, y in zip(a, b)).normalized()
        th = math.acos(c)
        s = math.sin(th)
        ka, kb = math.sin((1 - t) * th) / s, math.sin(t * th) / s
        return _Quaternion(ka * x + kb * y for x, y in zip(a, b))


class _Euler:
    def __init__(self, angles=(0.0, 0.0, 0.0), order='XYZ'):
        assert order == 'XYZ', 'only the XYZ order is used'
        self.angles = [float(a) for a in angles]

    def to_matrix(self):
        x, y, z = self.angles
        return (_Matrix.Rotation(z, 3, 'Z') @ _Matrix.Rotation(y, 3, 'Y')) @ _Matrix.Rotation(x, 3, 'X')

    def to_quaternion(self):
        return self.to_matrix().to_quaternion()


if not BLENDER:
    Vector, Matrix, Quaternion, Euler = _Vector, _Matrix, _Quaternion, _Euler
