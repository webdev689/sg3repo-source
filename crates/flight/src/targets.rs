//! The practice drones the craft shoots at, and the hits a tick leaves for the page to show. A drone holds still; shot
//! down, it waits, then comes back to its home whole.

use crate::frame::{Vector, add, dot, less, scaled};

/// How many drones there are, each in its own slot, and how near its middle a shot strikes it.
pub const TARGETS: usize = 6;
pub const TARGET_RADIUS: f64 = 3.0;
/// A drone's strength when whole.
pub const FULL_HP: f64 = 10.0;
/// The ticks a drone shot down waits before it comes back: 3 s.
pub const RESPAWN_TICKS: u32 = 180;
/// Where each slot's drone comes back to: 140 to 320 m north of where a flight starts, to either side, above and
/// below, so a craft starting level sees them all ahead within the lock's reach and its hold about the nose.
pub const HOMES: [Vector; TARGETS] = [
    [0.0, 140.0, 0.0],
    [-30.0, 170.0, 12.0],
    [35.0, 200.0, -10.0],
    [-55.0, 240.0, 25.0],
    [70.0, 280.0, 6.0],
    [-15.0, 320.0, -18.0],
];
/// How many hits a tick keeps for the page; any more are dropped.
pub const HITS: usize = 8;

/// A drone: where it is, its strength, and while shot down (no strength left), the ticks until it comes back.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Target {
    pub place: Vector,
    pub hp: f64,
    pub wait: u32,
}

impl Target {
    /// Whether it is up to be shot: it has strength left.
    #[must_use]
    pub fn is_live(&self) -> bool {
        self.hp > 0.0
    }
}

/// Every drone, whole at its home.
#[must_use]
pub const fn homed() -> [Target; TARGETS] {
    let mut targets = [Target { place: HOMES[0], hp: FULL_HP, wait: 0 }; TARGETS];
    let mut slot = 1;
    while slot < TARGETS {
        targets[slot].place = HOMES[slot];
        slot += 1;
    }
    targets
}

/// What a hit is, for the page's effects: a bolt's spark, a missile's blast, a drone shot down, or the phaser's burn.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum HitKind {
    #[default]
    None = 0,
    Spark = 1,
    Blast = 2,
    Down = 3,
    Burn = 4,
}

impl HitKind {
    pub const NAMES: [&str; 5] = ["none", "spark", "blast", "down", "burn"];
}

/// Where something hit this tick, and what.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Hit {
    pub place: Vector,
    pub kind: HitKind,
}

/// Keeps a hit in the first free slot of `hits`, or drops it when none is free.
pub(crate) fn record(hits: &mut [Hit; HITS], place: Vector, kind: HitKind) {
    if let Some(free) = hits.iter_mut().find(|hit| hit.kind == HitKind::None) {
        *free = Hit { place, kind };
    }
}

/// Each drone shot down a tick nearer coming back, and each whose wait is over back at its home, whole.
pub(crate) fn respawn(targets: &mut [Target; TARGETS]) {
    for (target, home) in targets.iter_mut().zip(HOMES) {
        if target.is_live() {
            continue;
        }
        *target = if target.wait <= 1 {
            Target { place: home, hp: FULL_HP, wait: 0 }
        } else {
            Target { wait: target.wait - 1, ..*target }
        };
    }
}

/// Takes `amount` from the drone in `slot` if it is live; shot down by it, it shows so and starts its wait.
pub(crate) fn damage(targets: &mut [Target; TARGETS], hits: &mut [Hit; HITS], slot: usize, amount: f64) {
    let Some(target) = targets.get_mut(slot).filter(|target| target.is_live()) else { return };
    target.hp -= amount;
    if !target.is_live() {
        (target.hp, target.wait) = (0.0, RESPAWN_TICKS);
        record(hits, target.place, HitKind::Down);
    }
}

/// The first live drone the way from `from` along `way` (to `from + way`) comes within `reach` of, by its slot, and
/// how far along the way it does, 0 to 1: nearest first, the lower slot where two tie. A way that starts within reach
/// meets it at once.
pub(crate) fn first_met(targets: &[Target; TARGETS], reach: f64, from: Vector, way: Vector) -> Option<(usize, f64)> {
    let long = dot(way, way);
    let mut first: Option<(usize, f64)> = None;
    for (slot, target) in targets.iter().enumerate().filter(|(_, target)| target.is_live()) {
        let off = less(from, target.place);
        let outside = dot(off, off) - reach * reach;
        let toward = dot(off, way);
        let along = if outside <= 0.0 {
            0.0
        } else if long > 0.0 && toward < 0.0 && toward * toward >= long * outside {
            // The nearer root of |from + way * t - target| = reach.
            (-toward - libm::sqrt(toward * toward - long * outside)) / long
        } else {
            continue;
        };
        if along <= 1.0 && first.is_none_or(|(_, nearest)| along < nearest) {
            first = Some((slot, along));
        }
    }
    first
}

/// The point `along` (0 to 1) of the way from `from` along `way`.
#[must_use]
pub(crate) fn at(from: Vector, way: Vector, along: f64) -> Vector {
    add(from, scaled(way, along))
}
