//! A mission's ground for the tests, as the bytes the page and the room's host write.

use mission::land::FORM;

/// A solid: its kind, 0 a shell, 1 a bay, 2 a rail and 3 a building's, the middle of its foot, its width, height and
/// depth, its turn.
pub type Solid = (i32, [f64; 3], [f64; 3], f64);

/// Square ground, a sample a metre.
pub struct Ground<'a> {
    pub west: i32,
    pub north: i32,
    pub side: i32,
    pub height: &'a dyn Fn(f64, f64) -> f64,
    pub flags: &'a dyn Fn(f64, f64) -> u8,
    /// The mission's edge: the bearing out over each side, degrees, and how far that way it is.
    pub sides: &'a [(f64, f64)],
    pub solids: &'a [Solid],
}

/// One number after another.
#[derive(Default)]
pub struct Bytes(pub Vec<u8>);
impl Bytes {
    pub fn whole(&mut self, value: i32) {
        self.0.extend_from_slice(&value.to_le_bytes());
    }
    pub fn metres(&mut self, value: f64) {
        self.whole((value * 1000.).round() as i32);
    }
    pub fn turn(&mut self, value: f64) {
        self.whole((value * 1e6).round() as i32);
    }
}

/// A building of the solids there are: its first and the stages each is there at, what it can take, the least blow it
/// feels and its flags.
pub type Building<'a> = (i32, &'a [i32], [i32; 3]);

pub fn bytes(ground: &Ground<'_>) -> Vec<u8> {
    built(ground, &[])
}

pub fn built(ground: &Ground<'_>, buildings: &[Building<'_>]) -> Vec<u8> {
    let mut out = Bytes::default();
    for value in [FORM, ground.west * 1000, ground.north * 1000, 1000, ground.side, ground.side] {
        out.whole(value);
    }
    let points = || {
        let side = ground.side;
        (0..side * side).map(move |at| (f64::from(ground.west + at % side), f64::from(ground.north + at / side)))
    };
    for (x, z) in points() {
        out.0.extend_from_slice(&(((ground.height)(x, z) * 100.).round() as i16).to_le_bytes());
    }
    out.0.extend(points().map(|(x, z)| (ground.flags)(x, z)));
    out.whole(ground.sides.len() as i32);
    for &(bearing, reach) in ground.sides {
        out.turn(bearing.to_radians());
        out.metres(reach);
    }
    out.whole(ground.solids.len() as i32);
    for &(kind, [x, foot, z], [width, high, depth], yaw) in ground.solids {
        out.whole(kind);
        for metres in [x, foot + high * 0.5, z, width, high, depth] {
            out.metres(metres);
        }
        out.turn(yaw);
    }
    out.whole(buildings.len() as i32);
    for &(first, stages, make) in buildings {
        for whole in [first, stages.len() as i32].into_iter().chain(make).chain(stages.iter().copied()) {
            out.whole(whole);
        }
    }
    out.0
}
