//! The craft's weapons and what they send flying: twin blasters firing bolts by turns, a rack of missiles, and a
//! phaser whose beam burns until it overheats. With a drone locked (lock.rs), a bolt leaves aimed at it and turns
//! after it, and a missile flies straight at it; without one, both guns' bolts meet ahead of the nose and a missile
//! flies straight on. Bolts and missiles live in fixed pools of slots, so a tick allocates nothing and walks them in
//! one order; a new one takes the first free slot, else the one with least life left.

use crate::craft::{Controls, Craft, Gun};
use crate::frame::{NOSE, Vector, add, dot, larger, length, less, rotated, scaled, smaller, toward};
use crate::targets::{HITS, Hit, HitKind, TARGET_RADIUS, TARGETS, Target, at, damage, first_met, record};
use rules::TICK_SECONDS;

/// The guns' muzzles, the missile tubes and the phaser's lens, in the craft's body axes, metres: where the ship's art
/// has them.
pub const MUZZLE_LEFT: Vector = [-3.45, 1.7, 0.35];
pub const MUZZLE_RIGHT: Vector = [3.45, 1.7, 0.35];
pub const TUBE_LEFT: Vector = [-1.2, -1.0, 1.12];
pub const TUBE_RIGHT: Vector = [1.2, -1.0, 1.12];
pub const LENS: Vector = [0.0, 6.6, -0.62];
/// The ticks between two bolts while the blaster is held: 0.11 s, to the nearest tick.
pub const GUN_TICKS: u32 = 7;
/// A bolt's speed over the craft's own along its way, the ticks it flies (1.8 s, past the lock's reach), the damage
/// it does, and its fastest turn after its lock, radians a second.
pub const BOLT_SPEED: f64 = 240.0;
pub const BOLT_TICKS: u32 = 108;
pub const BOLT_DAMAGE: f64 = 2.5;
pub const BOLT_TURN: f64 = 3.0;
/// How far ahead of the craft both guns' bolts meet with no lock, metres along the nose.
pub const CONVERGE: f64 = 200.0;
/// How many bolts can fly at once.
pub const BOLTS: usize = 48;
/// The missiles a full rack holds, the ticks between two launches (0.35 s), and the ticks to reload one while the
/// trigger is let go (1.6 s).
pub const RACK: u32 = 4;
pub const LAUNCH_TICKS: u32 = 21;
pub const RELOAD_TICKS: u32 = 96;
/// The missile doors' travel, seconds, open or shut, and the ticks they stay open after a launch (0.6 s).
pub const DOORS_SECONDS: f64 = 0.35;
pub const OPEN_TICKS: u32 = 36;
/// A missile's speed over the craft's along its way at launch, its push, and its top speed.
pub const MISSILE_KICK: f64 = 10.0;
pub const MISSILE_ACCEL: f64 = 120.0;
pub const MISSILE_SPEED: f64 = 150.0;
/// The ticks a missile flies (5 s), how near a drone's middle it bursts, how far its blast reaches, and the damage
/// the blast does to each drone whose middle it reaches.
pub const MISSILE_TICKS: u32 = 300;
pub const PROXIMITY: f64 = 3.5;
pub const BLAST_RADIUS: f64 = 8.0;
pub const BLAST_DAMAGE: f64 = 6.0;
/// How many missiles can fly at once.
pub const MISSILES: usize = 8;
/// The phaser's reach, and the damage a second it does to the drone it is on.
pub const PHASER_RANGE: f64 = 220.0;
pub const PHASER_DAMAGE: f64 = 10.0;
/// The phaser's heat gained a second while it fires and shed while it does not; at full heat it overheats, and fires
/// no more until it has cooled to `COOLED_AT`.
pub const HEAT_UP: f64 = 0.5;
pub const COOL: f64 = 0.35;
pub const COOLED_AT: f64 = 0.25;
/// The ticks between two burns shown while the beam is on a drone (0.1 s).
pub const BURN_TICKS: u32 = 6;

/// A bolt: where it is, its velocity, the ticks it has left to fly (a slot with none left is free), and the slot of
/// the drone locked as it was fired while that drone is up.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Bolt {
    pub place: Vector,
    pub velocity: Vector,
    pub life: u32,
    pub lock: Option<usize>,
}

/// A missile: where it is, its velocity, the ticks it has left to fly (a slot with none left is free), and the slot of
/// the drone locked as it was launched while that drone is up.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Missile {
    pub place: Vector,
    pub velocity: Vector,
    pub life: u32,
    pub lock: Option<usize>,
}

/// The drone in `slot`, if there is one and it is up.
fn live(targets: &[Target; TARGETS], slot: Option<usize>) -> Option<&Target> {
    slot.and_then(|slot| targets.get(slot)).filter(|target| target.is_live())
}

/// The way from `from` to `to`, of unit length, or none where they meet.
fn way_to(from: Vector, to: Vector) -> Option<Vector> {
    let off = less(to, from);
    let distance = length(off);
    (distance > 0.0).then(|| scaled(off, 1.0 / distance))
}

/// Each flying bolt a tick on, turned after its lock while that drone is up (else straight on, the lock let go), or
/// stopped where its way first meets a live drone, which sparks and takes its damage.
pub(crate) fn move_bolts(bolts: &mut [Bolt; BOLTS], targets: &mut [Target; TARGETS], hits: &mut [Hit; HITS]) {
    for bolt in bolts.iter_mut().filter(|bolt| bolt.life > 0) {
        let target = live(targets, bolt.lock).map(|target| target.place);
        bolt.lock = bolt.lock.filter(|_| target.is_some());
        if let Some(place) = target {
            let speed = length(bolt.velocity);
            let heading = if speed > 0.0 { scaled(bolt.velocity, 1.0 / speed) } else { [0.0; 3] };
            bolt.velocity = scaled(turned(heading, less(place, bolt.place), BOLT_TURN * TICK_SECONDS), speed);
        }
        let way = scaled(bolt.velocity, TICK_SECONDS);
        let struck = first_met(targets, TARGET_RADIUS, bolt.place, way);
        (bolt.place, bolt.life) = match struck {
            Some((_, along)) => (at(bolt.place, way, along), 0),
            None => (add(bolt.place, way), bolt.life - 1),
        };
        if let Some((slot, _)) = struck {
            record(hits, bolt.place, HitKind::Spark);
            damage(targets, hits, slot, BOLT_DAMAGE);
        }
    }
}

/// `heading` (a unit vector, or none) turned toward `wanted` by at most `most` radians; straight at it once within
/// reach. A heading straight away from it has no side to turn by, and is kept.
fn turned(heading: Vector, wanted: Vector, most: f64) -> Vector {
    let distance = length(wanted);
    if distance == 0.0 {
        return heading;
    }
    let wanted = scaled(wanted, 1.0 / distance);
    let along = dot(heading, wanted);
    if heading == [0.0; 3] || along >= libm::cos(most) {
        return wanted;
    }
    let side = less(wanted, scaled(heading, along));
    let wide = length(side);
    if wide == 0.0 {
        return heading;
    }
    add(scaled(heading, libm::cos(most)), scaled(side, libm::sin(most) / wide))
}

/// Each flying missile a tick on: headed straight at its lock while that drone is up (else straight on, the lock let
/// go), pushed up to its top speed, and moved; bursting where its way comes within `PROXIMITY` of a live drone, or
/// where its life ends.
pub(crate) fn move_missiles(
    missiles: &mut [Missile; MISSILES],
    targets: &mut [Target; TARGETS],
    hits: &mut [Hit; HITS],
) {
    for missile in missiles.iter_mut().filter(|missile| missile.life > 0) {
        let target = live(targets, missile.lock).map(|target| target.place);
        let lock = missile.lock.filter(|_| target.is_some());
        let speed = length(missile.velocity);
        let heading = if speed > 0.0 { scaled(missile.velocity, 1.0 / speed) } else { [0.0; 3] };
        let heading = target.and_then(|place| way_to(missile.place, place)).unwrap_or(heading);
        let speed =
            if speed < MISSILE_SPEED { smaller(speed + MISSILE_ACCEL * TICK_SECONDS, MISSILE_SPEED) } else { speed };
        let velocity = scaled(heading, speed);
        let way = scaled(velocity, TICK_SECONDS);
        let near = first_met(targets, PROXIMITY, missile.place, way);
        let place = near.map_or(add(missile.place, way), |(_, along)| at(missile.place, way, along));
        let life = if near.is_some() { 0 } else { missile.life - 1 };
        *missile = Missile { place, velocity, life, lock };
        if life == 0 {
            burst(targets, hits, place);
        }
    }
}

/// A missile's blast at `place`: it shows, and every live drone whose middle is in its reach takes its damage.
fn burst(targets: &mut [Target; TARGETS], hits: &mut [Hit; HITS], place: Vector) {
    record(hits, place, HitKind::Blast);
    for slot in 0..TARGETS {
        let reached = targets.get(slot).is_some_and(|target| length(less(target.place, place)) <= BLAST_RADIUS);
        if reached {
            damage(targets, hits, slot, BLAST_DAMAGE);
        }
    }
}

/// The craft's nose in the world.
fn nose(craft: &Craft) -> Vector {
    rotated(craft.turn, NOSE)
}

/// A shot from `place` toward `aim` (along the nose where they meet): its velocity, the craft's own speed that way,
/// if forward, and `kick` more, and the way it goes. Only the way counts: the craft's drift sideways is left behind,
/// so a shot goes where it is aimed.
fn shot(craft: &Craft, place: Vector, aim: Vector, kick: f64) -> Vector {
    let way = way_to(place, aim).unwrap_or_else(|| nose(craft));
    scaled(way, larger(dot(craft.velocity, way), 0.0) + kick)
}

/// The craft's guns this tick: while the blaster is held, a bolt from the gun whose turn it is each `GUN_TICKS`,
/// aimed at the locked drone, or with none, at the point `CONVERGE` ahead where both guns' bolts meet.
pub(crate) fn fire_blasters(
    craft: &Craft,
    controls: &Controls,
    bolts: &mut [Bolt; BOLTS],
    targets: &[Target; TARGETS],
) -> Craft {
    let gun_wait = craft.gun_wait.saturating_sub(1);
    if !controls.blaster || gun_wait > 0 {
        return Craft { gun_wait, ..*craft };
    }
    let place = craft.point(if craft.next_gun == Gun::Left { MUZZLE_LEFT } else { MUZZLE_RIGHT });
    let lock = craft.lock.filter(|slot| live(targets, Some(*slot)).is_some());
    let aim = live(targets, lock).map_or_else(|| craft.point([0.0, CONVERGE, 0.0]), |target| target.place);
    if let Some(slot) = bolts.iter_mut().min_by_key(|bolt| bolt.life) {
        *slot = Bolt { place, velocity: shot(craft, place, aim, BOLT_SPEED), life: BOLT_TICKS, lock };
    }
    Craft { gun_wait: GUN_TICKS, next_gun: craft.next_gun.other(), ..*craft }
}

/// The craft's launcher this tick: its doors open while the trigger is held with a missile in the rack, and for
/// `OPEN_TICKS` after a launch; a missile launched each `LAUNCH_TICKS` while held with the doors full open, by turns
/// from the tubes, straight at the locked drone, or with none along the nose; and one reloaded each `RELOAD_TICKS`
/// while the trigger is let go.
pub(crate) fn fire_missiles(
    craft: &Craft,
    controls: &Controls,
    missiles: &mut [Missile; MISSILES],
    targets: &[Target; TARGETS],
) -> Craft {
    let (missile_wait, open_wait) = (craft.missile_wait.saturating_sub(1), craft.open_wait.saturating_sub(1));
    let opening = (controls.missile && craft.rack > 0) || open_wait > 0;
    let doors = toward(craft.doors, if opening { 1.0 } else { 0.0 }, TICK_SECONDS / DOORS_SECONDS);
    let (rack, reload) = if controls.missile || craft.rack >= RACK {
        (craft.rack, RELOAD_TICKS)
    } else if craft.reload <= 1 {
        (craft.rack + 1, RELOAD_TICKS)
    } else {
        (craft.rack, craft.reload - 1)
    };
    let readied = Craft { missile_wait, open_wait, doors, rack, reload, ..*craft };
    if !controls.missile || rack == 0 || doors < 1.0 || missile_wait > 0 {
        return readied;
    }
    // The tubes take turns by the rack's count, so a full rack starts from the left.
    let place = craft.point(if rack % 2 == 0 { TUBE_LEFT } else { TUBE_RIGHT });
    let lock = craft.lock.filter(|slot| live(targets, Some(*slot)).is_some());
    let aim = live(targets, lock).map_or_else(|| add(place, nose(craft)), |target| target.place);
    if let Some(slot) = missiles.iter_mut().min_by_key(|missile| missile.life) {
        *slot = Missile { place, velocity: shot(craft, place, aim, MISSILE_KICK), life: MISSILE_TICKS, lock };
    }
    Craft { missile_wait: LAUNCH_TICKS, open_wait: OPEN_TICKS, rack: rack - 1, ..readied }
}

/// The craft's phaser this tick: while held and not overheated, its beam reaches along the nose from the lens to the
/// first live drone in its way, or its full reach, burning that drone and heating up, overheating at full heat; else
/// it is off and cools, ready again once cool enough.
pub(crate) fn fire_phaser(
    craft: &Craft,
    controls: &Controls,
    targets: &mut [Target; TARGETS],
    hits: &mut [Hit; HITS],
) -> Craft {
    let burn_wait = craft.burn_wait.saturating_sub(1);
    if !controls.phaser || craft.overheated {
        let heat = larger(craft.heat - COOL * TICK_SECONDS, 0.0);
        return Craft { heat, overheated: craft.overheated && heat > COOLED_AT, beam: 0.0, burn_wait, ..*craft };
    }
    let (from, way) = (craft.point(LENS), scaled(nose(craft), PHASER_RANGE));
    let on = first_met(targets, TARGET_RADIUS, from, way);
    let burn_wait = match on {
        Some((slot, along)) => {
            let burns = burn_wait == 0;
            if burns {
                record(hits, at(from, way, along), HitKind::Burn);
            }
            damage(targets, hits, slot, PHASER_DAMAGE * TICK_SECONDS);
            if burns { BURN_TICKS } else { burn_wait }
        }
        None => burn_wait,
    };
    let heat = smaller(craft.heat + HEAT_UP * TICK_SECONDS, 1.0);
    let beam = on.map_or(PHASER_RANGE, |(_, along)| along * PHASER_RANGE);
    Craft { heat, overheated: heat >= 1.0, beam, burn_wait, ..*craft }
}
