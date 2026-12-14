//! The lock: holding the nose on a drone for a moment locks onto it, and the bolts and missiles fired then go after
//! it. The drone nearest the nose's line within `AIM_ANGLE` is the one aimed at; aimed at for `LOCK_TICKS` it is
//! locked. A lock holds while its drone is up and within `LOCK_RANGE` and `KEEP_ANGLE` of the nose, and passes to
//! another drone once that one has been aimed at as long.

use crate::craft::Craft;
use crate::frame::{NOSE, dot, length, less, rotated};
use crate::targets::{TARGETS, Target};
use core::f64::consts::PI;

/// How far from the craft a drone can be aimed at or locked.
pub const LOCK_RANGE: f64 = 400.0;
/// How near the nose's line a drone is aimed at, and how near it a lock is kept, radians.
pub const AIM_ANGLE: f64 = 6.0 * PI / 180.0;
pub const KEEP_ANGLE: f64 = 30.0 * PI / 180.0;
/// The ticks a drone is aimed at before it is locked: 0.75 s.
pub const LOCK_TICKS: u32 = 45;

/// How far the drone in `slot` lies off the craft's nose, as the cosine of the angle, when it is up and within
/// `LOCK_RANGE`; none otherwise, or when it sits on the craft's middle.
fn off_nose(craft: &Craft, targets: &[Target; TARGETS], slot: usize) -> Option<f64> {
    let target = targets.get(slot).filter(|target| target.is_live())?;
    let off = less(target.place, craft.place);
    let distance = length(off);
    (distance > 0.0 && distance <= LOCK_RANGE).then(|| dot(off, rotated(craft.turn, NOSE)) / distance)
}

/// The live drone nearest the nose's line within `AIM_ANGLE` and `LOCK_RANGE`, the lower slot where two tie.
fn aimed_at(craft: &Craft, targets: &[Target; TARGETS]) -> Option<usize> {
    let widest = libm::cos(AIM_ANGLE);
    let mut nearest: Option<(usize, f64)> = None;
    for slot in 0..TARGETS {
        let Some(along) = off_nose(craft, targets, slot) else { continue };
        if along >= widest && nearest.is_none_or(|(_, best)| along > best) {
            nearest = Some((slot, along));
        }
    }
    nearest.map(|(slot, _)| slot)
}

/// The craft's aim and lock after it has moved and what is in flight has struck: the drone aimed at counts a tick
/// more, or starts its count, or none is; a drone aimed at for `LOCK_TICKS` is locked; else the lock is kept while
/// its drone is up and within reach and `KEEP_ANGLE` of the nose, and let go otherwise.
#[must_use]
pub(crate) fn track(craft: &Craft, targets: &[Target; TARGETS]) -> Craft {
    let aim = aimed_at(craft, targets);
    let aim_ticks = match aim {
        Some(slot) if craft.aim == Some(slot) => (craft.aim_ticks + 1).min(LOCK_TICKS),
        Some(_) => 1,
        None => 0,
    };
    let keeps = |slot: &usize| off_nose(craft, targets, *slot).is_some_and(|along| along >= libm::cos(KEEP_ANGLE));
    let lock = if aim_ticks >= LOCK_TICKS { aim } else { craft.lock.filter(keeps) };
    Craft { aim, aim_ticks, lock, ..*craft }
}
