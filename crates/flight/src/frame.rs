//! The maths of a craft's frame. A vector is three numbers, metres or metres a second, x east, y north, z up; a turn
//! is a unit quaternion (w, x, y, z) that carries the craft's body axes onto the world's: +X its right, +Y its nose,
//! +Z its top. Plain sums and libm only, so each answer is the same to the bit on every machine.

/// A vector: x, y, z.
pub type Vector = [f64; 3];
/// A turn as a unit quaternion: w, x, y, z.
pub type Turn = [f64; 4];

/// No turn at all: the nose north, the right wing east, the top up.
pub const LEVEL: Turn = [1.0, 0.0, 0.0, 0.0];
/// The body's nose, along its +Y.
pub const NOSE: Vector = [0.0, 1.0, 0.0];

#[must_use]
pub fn add(a: Vector, b: Vector) -> Vector {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

#[must_use]
pub fn less(a: Vector, b: Vector) -> Vector {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

#[must_use]
pub fn scaled(vector: Vector, by: f64) -> Vector {
    [vector[0] * by, vector[1] * by, vector[2] * by]
}

#[must_use]
pub fn dot(a: Vector, b: Vector) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

#[must_use]
pub fn cross(a: Vector, b: Vector) -> Vector {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

#[must_use]
pub fn length(vector: Vector) -> f64 {
    libm::sqrt(dot(vector, vector))
}

/// The larger of two numbers. `f64::max` is the platform's, whichever zero it gives; this is the same everywhere.
#[must_use]
pub fn larger(one: f64, other: f64) -> f64 {
    if one > other { one } else { other }
}

/// The smaller of two numbers, as `larger`.
#[must_use]
pub fn smaller(one: f64, other: f64) -> f64 {
    if one < other { one } else { other }
}

/// `from` moved toward `to` by at most `most`, landing on it exactly once within reach.
#[must_use]
pub fn toward(from: f64, to: f64, most: f64) -> f64 {
    if (to - from).abs() <= most {
        to
    } else if to > from {
        from + most
    } else {
        from - most
    }
}

/// The square of a turn's length: 1 for a unit quaternion.
#[must_use]
pub fn length_squared(turn: Turn) -> f64 {
    turn[0] * turn[0] + turn[1] * turn[1] + turn[2] * turn[2] + turn[3] * turn[3]
}

/// The turn scaled back to unit length, so many ticks of small turns never let it drift.
#[must_use]
pub fn normalised(turn: Turn) -> Turn {
    let length = libm::sqrt(length_squared(turn));
    [turn[0] / length, turn[1] / length, turn[2] / length, turn[3] / length]
}

/// `a` then `b`, as the quaternion product a ⊗ b.
#[must_use]
pub fn product(a: Turn, b: Turn) -> Turn {
    [
        a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
        a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
        a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
        a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
    ]
}

/// A vector in the body's axes carried into the world's: v + 2w(u × v) + 2u × (u × v), u the turn's x, y, z.
#[must_use]
pub fn rotated(turn: Turn, vector: Vector) -> Vector {
    let axis = [turn[1], turn[2], turn[3]];
    let twice = scaled(cross(axis, vector), 2.0);
    add(add(vector, scaled(twice, turn[0])), cross(axis, twice))
}

/// A vector in the world's axes read in the body's: the turn undone.
#[must_use]
pub fn unrotated(turn: Turn, vector: Vector) -> Vector {
    rotated([turn[0], -turn[1], -turn[2], -turn[3]], vector)
}

/// The turn after spinning at `rates` about the body's own axes (radians a second, right-handed) for `seconds`:
/// q ⊗ exp(ω t / 2), back to unit length.
#[must_use]
pub fn spun(turn: Turn, rates: Vector, seconds: f64) -> Turn {
    let speed = length(rates);
    let half = speed * seconds / 2.0;
    let along = if speed > 0.0 { libm::sin(half) / speed } else { 0.0 };
    let step = [libm::cos(half), rates[0] * along, rates[1] * along, rates[2] * along];
    normalised(product(turn, step))
}
