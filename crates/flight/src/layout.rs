//! A world's numbers as plain 64-bit floats in one fixed order: how it crosses the flight's WebAssembly door with
//! every bit intact, and what its fingerprint is taken over. `cargo xtask schema` writes these numbers out for
//! TypeScript, so the page never restates the layout by hand. A flag is held when its number is over a half; a count
//! is a whole number; a share is 0 to 1.

use crate::craft::{
    Controls, Craft, Gun, JET_NOSE_DOWN, JET_NOSE_LEFT, JET_NOSE_RIGHT, JET_NOSE_UP, JET_TAIL_LEFT, JET_TAIL_LEFT_DOWN,
    JET_TAIL_LEFT_UP, JET_TAIL_RIGHT, JET_TAIL_RIGHT_DOWN, JET_TAIL_RIGHT_UP, Thrust,
};
use crate::frame::length_squared;
use crate::lock::LOCK_TICKS;
use crate::step::{World, start};
use crate::targets::{FULL_HP, HITS, Hit, HitKind, TARGETS, Target};
use crate::weapons::{BOLTS, Bolt, MISSILES, Missile, RACK};
pub use rules::layout::fingerprint;

/// A craft's numbers: its place, velocity, turn (w, x, y, z) and rates; its gear's and doors' shares, its phaser's
/// heat and whether it has overheated; the drone it aims at (its slot, or -1), the ticks it has, and the drone it has
/// locked (or -1); the ticks until a gun fires and which fires next; the ticks until a missile launches, the doors may
/// shut, a missile is reloaded and a burn shows; the missiles in the rack. Then what it shows, written and never read
/// back: its engines' thrust, its jets as bits, its beam's length and its speed.
pub const CRAFT_X: usize = 0;
pub const CRAFT_Y: usize = 1;
pub const CRAFT_Z: usize = 2;
pub const CRAFT_VX: usize = 3;
pub const CRAFT_VY: usize = 4;
pub const CRAFT_VZ: usize = 5;
pub const CRAFT_QW: usize = 6;
pub const CRAFT_QX: usize = 7;
pub const CRAFT_QY: usize = 8;
pub const CRAFT_QZ: usize = 9;
pub const CRAFT_PITCH_RATE: usize = 10;
pub const CRAFT_ROLL_RATE: usize = 11;
pub const CRAFT_YAW_RATE: usize = 12;
pub const CRAFT_GEAR: usize = 13;
pub const CRAFT_DOORS: usize = 14;
pub const CRAFT_HEAT: usize = 15;
pub const CRAFT_OVERHEATED: usize = 16;
pub const CRAFT_AIM: usize = 17;
pub const CRAFT_AIM_TICKS: usize = 18;
pub const CRAFT_LOCK: usize = 19;
pub const CRAFT_GUN_WAIT: usize = 20;
pub const CRAFT_NEXT_GUN: usize = 21;
pub const CRAFT_MISSILE_WAIT: usize = 22;
pub const CRAFT_OPEN_WAIT: usize = 23;
pub const CRAFT_RELOAD: usize = 24;
pub const CRAFT_BURN_WAIT: usize = 25;
pub const CRAFT_RACK: usize = 26;
pub const CRAFT_THRUST: usize = 27;
pub const CRAFT_JETS: usize = 28;
pub const CRAFT_BEAM: usize = 29;
pub const CRAFT_SPEED: usize = 30;
pub const CRAFT_FLOATS: usize = 31;
/// A bolt's numbers, from `BOLTS_AT` on, `BOLT_FLOATS` for each of its `BOLTS` slots: place, velocity, ticks left,
/// and its lock's slot or -1.
pub const BOLTS_AT: usize = CRAFT_FLOATS;
pub const BOLT_X: usize = 0;
pub const BOLT_Y: usize = 1;
pub const BOLT_Z: usize = 2;
pub const BOLT_VX: usize = 3;
pub const BOLT_VY: usize = 4;
pub const BOLT_VZ: usize = 5;
pub const BOLT_LIFE: usize = 6;
pub const BOLT_LOCK: usize = 7;
pub const BOLT_FLOATS: usize = 8;
/// A missile's numbers, from `MISSILES_AT` on: place, velocity, ticks left, and its lock's slot or -1.
pub const MISSILES_AT: usize = BOLTS_AT + BOLTS * BOLT_FLOATS;
pub const MISSILE_X: usize = 0;
pub const MISSILE_Y: usize = 1;
pub const MISSILE_Z: usize = 2;
pub const MISSILE_VX: usize = 3;
pub const MISSILE_VY: usize = 4;
pub const MISSILE_VZ: usize = 5;
pub const MISSILE_LIFE: usize = 6;
pub const MISSILE_LOCK: usize = 7;
pub const MISSILE_FLOATS: usize = 8;
/// A drone's numbers, from `TARGETS_AT` on: place, strength, and the ticks until it comes back.
pub const TARGETS_AT: usize = MISSILES_AT + MISSILES * MISSILE_FLOATS;
pub const TARGET_X: usize = 0;
pub const TARGET_Y: usize = 1;
pub const TARGET_Z: usize = 2;
pub const TARGET_HP: usize = 3;
pub const TARGET_WAIT: usize = 4;
pub const TARGET_FLOATS: usize = 5;
/// A hit's numbers, from `HITS_AT` on, written and never read back: place and kind, `KIND_NONE` in a free slot.
pub const HITS_AT: usize = TARGETS_AT + TARGETS * TARGET_FLOATS;
pub const HIT_X: usize = 0;
pub const HIT_Y: usize = 1;
pub const HIT_Z: usize = 2;
pub const HIT_KIND: usize = 3;
pub const HIT_FLOATS: usize = 4;
/// A world's numbers: a craft, then its bolts, missiles, drones and hits.
pub const WORLD_FLOATS: usize = HITS_AT + HITS * HIT_FLOATS;
/// The controls' numbers: the six axes, then the boost, the gear, the blaster, the missile and the phaser.
pub const CONTROLS_FORWARD: usize = 0;
pub const CONTROLS_STRAFE: usize = 1;
pub const CONTROLS_LIFT: usize = 2;
pub const CONTROLS_YAW: usize = 3;
pub const CONTROLS_PITCH: usize = 4;
pub const CONTROLS_ROLL: usize = 5;
pub const CONTROLS_BOOST: usize = 6;
pub const CONTROLS_GEAR: usize = 7;
pub const CONTROLS_BLASTER: usize = 8;
pub const CONTROLS_MISSILE: usize = 9;
pub const CONTROLS_PHASER: usize = 10;
pub const CONTROLS_FLOATS: usize = 11;
/// One step's numbers through the door: a world, then the controls that step it.
pub const STEP_FLOATS: usize = WORLD_FLOATS + CONTROLS_FLOATS;
/// How far a turn's squared length may stray from 1 and still be a turn: rounding's drift, never a real stretch.
pub const UNIT_TOLERANCE: f64 = 1e-6;

/// Every number above, then each kind of hit's, each thrust's and each jet's bit, by the name TypeScript reads it
/// by, in the order the flight's door hands them over.
pub const EXPORTED: [(&str, usize); 101] = [
    ("CRAFT_X", CRAFT_X),
    ("CRAFT_Y", CRAFT_Y),
    ("CRAFT_Z", CRAFT_Z),
    ("CRAFT_VX", CRAFT_VX),
    ("CRAFT_VY", CRAFT_VY),
    ("CRAFT_VZ", CRAFT_VZ),
    ("CRAFT_QW", CRAFT_QW),
    ("CRAFT_QX", CRAFT_QX),
    ("CRAFT_QY", CRAFT_QY),
    ("CRAFT_QZ", CRAFT_QZ),
    ("CRAFT_PITCH_RATE", CRAFT_PITCH_RATE),
    ("CRAFT_ROLL_RATE", CRAFT_ROLL_RATE),
    ("CRAFT_YAW_RATE", CRAFT_YAW_RATE),
    ("CRAFT_GEAR", CRAFT_GEAR),
    ("CRAFT_DOORS", CRAFT_DOORS),
    ("CRAFT_HEAT", CRAFT_HEAT),
    ("CRAFT_OVERHEATED", CRAFT_OVERHEATED),
    ("CRAFT_AIM", CRAFT_AIM),
    ("CRAFT_AIM_TICKS", CRAFT_AIM_TICKS),
    ("CRAFT_LOCK", CRAFT_LOCK),
    ("CRAFT_GUN_WAIT", CRAFT_GUN_WAIT),
    ("CRAFT_NEXT_GUN", CRAFT_NEXT_GUN),
    ("CRAFT_MISSILE_WAIT", CRAFT_MISSILE_WAIT),
    ("CRAFT_OPEN_WAIT", CRAFT_OPEN_WAIT),
    ("CRAFT_RELOAD", CRAFT_RELOAD),
    ("CRAFT_BURN_WAIT", CRAFT_BURN_WAIT),
    ("CRAFT_RACK", CRAFT_RACK),
    ("CRAFT_THRUST", CRAFT_THRUST),
    ("CRAFT_JETS", CRAFT_JETS),
    ("CRAFT_BEAM", CRAFT_BEAM),
    ("CRAFT_SPEED", CRAFT_SPEED),
    ("CRAFT_FLOATS", CRAFT_FLOATS),
    ("BOLTS_AT", BOLTS_AT),
    ("BOLT_X", BOLT_X),
    ("BOLT_Y", BOLT_Y),
    ("BOLT_Z", BOLT_Z),
    ("BOLT_VX", BOLT_VX),
    ("BOLT_VY", BOLT_VY),
    ("BOLT_VZ", BOLT_VZ),
    ("BOLT_LIFE", BOLT_LIFE),
    ("BOLT_LOCK", BOLT_LOCK),
    ("BOLT_FLOATS", BOLT_FLOATS),
    ("BOLTS", BOLTS),
    ("MISSILES_AT", MISSILES_AT),
    ("MISSILE_X", MISSILE_X),
    ("MISSILE_Y", MISSILE_Y),
    ("MISSILE_Z", MISSILE_Z),
    ("MISSILE_VX", MISSILE_VX),
    ("MISSILE_VY", MISSILE_VY),
    ("MISSILE_VZ", MISSILE_VZ),
    ("MISSILE_LIFE", MISSILE_LIFE),
    ("MISSILE_LOCK", MISSILE_LOCK),
    ("MISSILE_FLOATS", MISSILE_FLOATS),
    ("MISSILES", MISSILES),
    ("TARGETS_AT", TARGETS_AT),
    ("TARGET_X", TARGET_X),
    ("TARGET_Y", TARGET_Y),
    ("TARGET_Z", TARGET_Z),
    ("TARGET_HP", TARGET_HP),
    ("TARGET_WAIT", TARGET_WAIT),
    ("TARGET_FLOATS", TARGET_FLOATS),
    ("TARGETS", TARGETS),
    ("HITS_AT", HITS_AT),
    ("HIT_X", HIT_X),
    ("HIT_Y", HIT_Y),
    ("HIT_Z", HIT_Z),
    ("HIT_KIND", HIT_KIND),
    ("HIT_FLOATS", HIT_FLOATS),
    ("HITS", HITS),
    ("WORLD_FLOATS", WORLD_FLOATS),
    ("CONTROLS_FORWARD", CONTROLS_FORWARD),
    ("CONTROLS_STRAFE", CONTROLS_STRAFE),
    ("CONTROLS_LIFT", CONTROLS_LIFT),
    ("CONTROLS_YAW", CONTROLS_YAW),
    ("CONTROLS_PITCH", CONTROLS_PITCH),
    ("CONTROLS_ROLL", CONTROLS_ROLL),
    ("CONTROLS_BOOST", CONTROLS_BOOST),
    ("CONTROLS_GEAR", CONTROLS_GEAR),
    ("CONTROLS_BLASTER", CONTROLS_BLASTER),
    ("CONTROLS_MISSILE", CONTROLS_MISSILE),
    ("CONTROLS_PHASER", CONTROLS_PHASER),
    ("CONTROLS_FLOATS", CONTROLS_FLOATS),
    ("STEP_FLOATS", STEP_FLOATS),
    ("KIND_NONE", HitKind::None as usize),
    ("KIND_SPARK", HitKind::Spark as usize),
    ("KIND_BLAST", HitKind::Blast as usize),
    ("KIND_DOWN", HitKind::Down as usize),
    ("KIND_BURN", HitKind::Burn as usize),
    ("THRUST_NONE", Thrust::None as usize),
    ("THRUST_LOW", Thrust::Low as usize),
    ("THRUST_HIGH", Thrust::High as usize),
    ("JET_NOSE_LEFT", JET_NOSE_LEFT as usize),
    ("JET_NOSE_RIGHT", JET_NOSE_RIGHT as usize),
    ("JET_NOSE_UP", JET_NOSE_UP as usize),
    ("JET_NOSE_DOWN", JET_NOSE_DOWN as usize),
    ("JET_TAIL_LEFT", JET_TAIL_LEFT as usize),
    ("JET_TAIL_RIGHT", JET_TAIL_RIGHT as usize),
    ("JET_TAIL_LEFT_UP", JET_TAIL_LEFT_UP as usize),
    ("JET_TAIL_LEFT_DOWN", JET_TAIL_LEFT_DOWN as usize),
    ("JET_TAIL_RIGHT_UP", JET_TAIL_RIGHT_UP as usize),
    ("JET_TAIL_RIGHT_DOWN", JET_TAIL_RIGHT_DOWN as usize),
];

const fn flag(held: bool) -> f64 {
    if held { 1.0 } else { 0.0 }
}

/// A number as a count, when it is a whole number a count holds.
fn count(number: f64) -> Option<u32> {
    let whole = number as u32;
    (f64::from(whole) == number).then_some(whole)
}

/// A drone's slot or none (-1) as a number.
fn slot_number(slot: Option<usize>) -> f64 {
    slot.map_or(-1.0, |slot| slot as f64)
}

/// A number as a drone's slot or none, when it is -1 or a slot: `None` when it is neither.
fn slot(number: f64) -> Option<Option<usize>> {
    if number == -1.0 {
        return Some(None);
    }
    count(number).map(|slot| slot as usize).filter(|slot| *slot < TARGETS).map(Some)
}

/// A number as a share, when it is one: 0 to 1.
fn share(number: f64) -> Option<f64> {
    (0.0..=1.0).contains(&number).then_some(number)
}

/// Whether every one of `numbers` is finite.
fn finite(numbers: &[f64]) -> bool {
    numbers.iter().all(|number| number.is_finite())
}

impl Craft {
    #[must_use]
    pub fn to_floats(&self) -> [f64; CRAFT_FLOATS] {
        let mut floats = [0.0; CRAFT_FLOATS];
        [floats[CRAFT_X], floats[CRAFT_Y], floats[CRAFT_Z]] = self.place;
        [floats[CRAFT_VX], floats[CRAFT_VY], floats[CRAFT_VZ]] = self.velocity;
        [floats[CRAFT_QW], floats[CRAFT_QX], floats[CRAFT_QY], floats[CRAFT_QZ]] = self.turn;
        [floats[CRAFT_PITCH_RATE], floats[CRAFT_ROLL_RATE], floats[CRAFT_YAW_RATE]] = self.rates;
        (floats[CRAFT_GEAR], floats[CRAFT_DOORS], floats[CRAFT_HEAT]) = (self.gear, self.doors, self.heat);
        (floats[CRAFT_OVERHEATED], floats[CRAFT_GUN_WAIT]) = (flag(self.overheated), f64::from(self.gun_wait));
        (floats[CRAFT_AIM], floats[CRAFT_AIM_TICKS]) = (slot_number(self.aim), f64::from(self.aim_ticks));
        floats[CRAFT_LOCK] = slot_number(self.lock);
        (floats[CRAFT_NEXT_GUN], floats[CRAFT_MISSILE_WAIT]) =
            (f64::from(self.next_gun as u8), f64::from(self.missile_wait));
        (floats[CRAFT_OPEN_WAIT], floats[CRAFT_RELOAD]) = (f64::from(self.open_wait), f64::from(self.reload));
        (floats[CRAFT_BURN_WAIT], floats[CRAFT_RACK]) = (f64::from(self.burn_wait), f64::from(self.rack));
        (floats[CRAFT_THRUST], floats[CRAFT_JETS]) = (f64::from(self.thrust as u8), f64::from(self.jets));
        (floats[CRAFT_BEAM], floats[CRAFT_SPEED]) = (self.beam, self.speed());
        floats
    }

    /// The craft the numbers hold, or `None` when one is not finite, its turn is not about unit length, a share is
    /// outside 0 to 1, or a count, a drone's slot, its rack or its next gun is no number it can be: a craft never takes
    /// a NaN or an infinity. What it shows is left unread.
    #[must_use]
    pub fn from_floats(floats: &[f64; CRAFT_FLOATS]) -> Option<Self> {
        let next_gun = Gun::ALL.into_iter().find(|gun| f64::from(*gun as u8) == floats[CRAFT_NEXT_GUN])?;
        let craft = Self {
            place: [floats[CRAFT_X], floats[CRAFT_Y], floats[CRAFT_Z]],
            velocity: [floats[CRAFT_VX], floats[CRAFT_VY], floats[CRAFT_VZ]],
            turn: [floats[CRAFT_QW], floats[CRAFT_QX], floats[CRAFT_QY], floats[CRAFT_QZ]],
            rates: [floats[CRAFT_PITCH_RATE], floats[CRAFT_ROLL_RATE], floats[CRAFT_YAW_RATE]],
            gear: share(floats[CRAFT_GEAR])?,
            doors: share(floats[CRAFT_DOORS])?,
            heat: share(floats[CRAFT_HEAT])?,
            overheated: floats[CRAFT_OVERHEATED] > 0.5,
            aim: slot(floats[CRAFT_AIM])?,
            aim_ticks: count(floats[CRAFT_AIM_TICKS]).filter(|ticks| *ticks <= LOCK_TICKS)?,
            lock: slot(floats[CRAFT_LOCK])?,
            gun_wait: count(floats[CRAFT_GUN_WAIT])?,
            next_gun,
            missile_wait: count(floats[CRAFT_MISSILE_WAIT])?,
            open_wait: count(floats[CRAFT_OPEN_WAIT])?,
            reload: count(floats[CRAFT_RELOAD])?,
            burn_wait: count(floats[CRAFT_BURN_WAIT])?,
            rack: count(floats[CRAFT_RACK]).filter(|rack| *rack <= RACK)?,
            thrust: Thrust::None,
            jets: 0,
            beam: 0.0,
        };
        let finite = finite(&craft.place) && finite(&craft.velocity) && finite(&craft.turn) && finite(&craft.rates);
        let unit = (length_squared(craft.turn) - 1.0).abs() <= UNIT_TOLERANCE;
        (finite && unit).then_some(craft)
    }
}

impl Bolt {
    #[must_use]
    pub fn to_floats(&self) -> [f64; BOLT_FLOATS] {
        let mut floats = [0.0; BOLT_FLOATS];
        [floats[BOLT_X], floats[BOLT_Y], floats[BOLT_Z]] = self.place;
        [floats[BOLT_VX], floats[BOLT_VY], floats[BOLT_VZ]] = self.velocity;
        (floats[BOLT_LIFE], floats[BOLT_LOCK]) = (f64::from(self.life), slot_number(self.lock));
        floats
    }

    /// The bolt the numbers hold, or `None` when one is not finite, its life is no count, or its lock is neither -1
    /// nor a drone's slot.
    #[must_use]
    pub fn from_floats(floats: &[f64; BOLT_FLOATS]) -> Option<Self> {
        let place = [floats[BOLT_X], floats[BOLT_Y], floats[BOLT_Z]];
        let velocity = [floats[BOLT_VX], floats[BOLT_VY], floats[BOLT_VZ]];
        let bolt = Self { place, velocity, life: count(floats[BOLT_LIFE])?, lock: slot(floats[BOLT_LOCK])? };
        (finite(&place) && finite(&velocity)).then_some(bolt)
    }
}

impl Missile {
    #[must_use]
    pub fn to_floats(&self) -> [f64; MISSILE_FLOATS] {
        let mut floats = [0.0; MISSILE_FLOATS];
        [floats[MISSILE_X], floats[MISSILE_Y], floats[MISSILE_Z]] = self.place;
        [floats[MISSILE_VX], floats[MISSILE_VY], floats[MISSILE_VZ]] = self.velocity;
        (floats[MISSILE_LIFE], floats[MISSILE_LOCK]) = (f64::from(self.life), slot_number(self.lock));
        floats
    }

    /// The missile the numbers hold, or `None` when one is not finite, its life is no count, or its lock is neither
    /// -1 nor a drone's slot.
    #[must_use]
    pub fn from_floats(floats: &[f64; MISSILE_FLOATS]) -> Option<Self> {
        let lock = slot(floats[MISSILE_LOCK])?;
        let place = [floats[MISSILE_X], floats[MISSILE_Y], floats[MISSILE_Z]];
        let velocity = [floats[MISSILE_VX], floats[MISSILE_VY], floats[MISSILE_VZ]];
        let missile = Self { place, velocity, life: count(floats[MISSILE_LIFE])?, lock };
        (finite(&place) && finite(&velocity)).then_some(missile)
    }
}

impl Target {
    #[must_use]
    pub fn to_floats(&self) -> [f64; TARGET_FLOATS] {
        let mut floats = [0.0; TARGET_FLOATS];
        [floats[TARGET_X], floats[TARGET_Y], floats[TARGET_Z]] = self.place;
        (floats[TARGET_HP], floats[TARGET_WAIT]) = (self.hp, f64::from(self.wait));
        floats
    }

    /// The drone the numbers hold, or `None` when one is not finite, its strength is outside none to full, or its
    /// wait is no count.
    #[must_use]
    pub fn from_floats(floats: &[f64; TARGET_FLOATS]) -> Option<Self> {
        let place = [floats[TARGET_X], floats[TARGET_Y], floats[TARGET_Z]];
        let hp = Some(floats[TARGET_HP]).filter(|hp| (0.0..=FULL_HP).contains(hp))?;
        let target = Self { place, hp, wait: count(floats[TARGET_WAIT])? };
        finite(&place).then_some(target)
    }
}

impl Hit {
    #[must_use]
    pub fn to_floats(&self) -> [f64; HIT_FLOATS] {
        let mut floats = [0.0; HIT_FLOATS];
        [floats[HIT_X], floats[HIT_Y], floats[HIT_Z]] = self.place;
        floats[HIT_KIND] = f64::from(self.kind as u8);
        floats
    }
}

/// Each of `items`' numbers, `N` for each, into `floats` from `at` on.
fn write<const N: usize>(floats: &mut [f64], at: usize, items: impl Iterator<Item = [f64; N]>) {
    let slots = floats.get_mut(at..).map(|rest| rest.as_chunks_mut::<N>().0).unwrap_or_default();
    for (slot, numbers) in slots.iter_mut().zip(items) {
        *slot = numbers;
    }
}

/// Each of `items` read from `floats` from `at` on, `N` numbers for each; `false` when one is not one.
fn read<const N: usize, T>(floats: &[f64], at: usize, items: &mut [T], from: fn(&[f64; N]) -> Option<T>) -> bool {
    let slots = floats.get(at..).map(|rest| rest.as_chunks::<N>().0).unwrap_or_default();
    for (item, numbers) in items.iter_mut().zip(slots) {
        let Some(read) = from(numbers) else { return false };
        *item = read;
    }
    slots.len() >= items.len()
}

impl World {
    #[must_use]
    pub fn to_floats(&self) -> [f64; WORLD_FLOATS] {
        let mut floats = [0.0; WORLD_FLOATS];
        write(&mut floats, 0, core::iter::once(self.craft.to_floats()));
        write(&mut floats, BOLTS_AT, self.bolts.iter().map(Bolt::to_floats));
        write(&mut floats, MISSILES_AT, self.missiles.iter().map(Missile::to_floats));
        write(&mut floats, TARGETS_AT, self.targets.iter().map(Target::to_floats));
        write(&mut floats, HITS_AT, self.hits.iter().map(Hit::to_floats));
        floats
    }

    /// The world the numbers hold, or `None` when its craft, a bolt, a missile or a drone is none (each `from_floats`
    /// says when): a world never takes a NaN or an infinity, nor a count it cannot hold. Its hits and what its craft
    /// shows are left unread.
    #[must_use]
    pub fn from_floats(floats: &[f64; WORLD_FLOATS]) -> Option<Self> {
        let mut world = start();
        let (craft, _) = floats.split_first_chunk::<CRAFT_FLOATS>()?;
        world.craft = Craft::from_floats(craft)?;
        let whole = read(floats, BOLTS_AT, &mut world.bolts, Bolt::from_floats)
            && read(floats, MISSILES_AT, &mut world.missiles, Missile::from_floats)
            && read(floats, TARGETS_AT, &mut world.targets, Target::from_floats);
        whole.then_some(world)
    }

    /// Whether every number it writes is finite.
    #[must_use]
    pub fn is_finite(&self) -> bool {
        finite(&self.to_floats())
    }
}

impl Controls {
    #[must_use]
    pub fn to_floats(&self) -> [f64; CONTROLS_FLOATS] {
        let mut floats = [0.0; CONTROLS_FLOATS];
        (floats[CONTROLS_FORWARD], floats[CONTROLS_STRAFE], floats[CONTROLS_LIFT]) =
            (self.forward, self.strafe, self.lift);
        (floats[CONTROLS_YAW], floats[CONTROLS_PITCH], floats[CONTROLS_ROLL]) = (self.yaw, self.pitch, self.roll);
        (floats[CONTROLS_BOOST], floats[CONTROLS_GEAR]) = (flag(self.boost), flag(self.gear));
        (floats[CONTROLS_BLASTER], floats[CONTROLS_MISSILE], floats[CONTROLS_PHASER]) =
            (flag(self.blaster), flag(self.missile), flag(self.phaser));
        floats
    }

    /// The controls the numbers hold, as they are: the flight holds each axis to its range as it steps, and a flag
    /// that is no number is let go.
    #[must_use]
    pub fn from_floats(floats: &[f64; CONTROLS_FLOATS]) -> Self {
        Self {
            forward: floats[CONTROLS_FORWARD],
            strafe: floats[CONTROLS_STRAFE],
            lift: floats[CONTROLS_LIFT],
            yaw: floats[CONTROLS_YAW],
            pitch: floats[CONTROLS_PITCH],
            roll: floats[CONTROLS_ROLL],
            boost: floats[CONTROLS_BOOST] > 0.5,
            gear: floats[CONTROLS_GEAR] > 0.5,
            blaster: floats[CONTROLS_BLASTER] > 0.5,
            missile: floats[CONTROLS_MISSILE] > 0.5,
            phaser: floats[CONTROLS_PHASER] > 0.5,
        }
    }
}

#[cfg(test)]
#[path = "layout_tests.rs"]
mod tests;
