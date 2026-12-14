//! What the flight agrees on wherever it runs: a scripted flight through every way it flies and fights, and a sweep
//! of worlds the script never makes, each stepped once. Their fingerprint is pinned in `crates/flight/agreed.txt`,
//! checked by the flight's own test and through its WebAssembly door by the page's.

use crate::craft::{BOOST, CRUISE, Controls, DEADZONE, Gun};
use crate::frame::{LEVEL, normalised};
use crate::layout::fingerprint as fingerprint_of;
use crate::lock::{AIM_ANGLE, KEEP_ANGLE, LOCK_RANGE, LOCK_TICKS};
use crate::targets::{FULL_HP, RESPAWN_TICKS, TARGET_RADIUS, TARGETS, Target};
use crate::weapons::{
    BOLT_TICKS, BOLTS, BURN_TICKS, Bolt, COOL, COOLED_AT, GUN_TICKS, HEAT_UP, LAUNCH_TICKS, MISSILE_TICKS, Missile,
    OPEN_TICKS, PROXIMITY, RACK, RELOAD_TICKS,
};
use crate::{World, start, step};
use alloc::vec::Vec;
use rules::TICK_SECONDS;

/// Ticks, then the controls held for them.
pub type Phase = (u32, Controls);

/// Nothing held but the gear, wanted up.
const UP: Controls = Controls {
    forward: 0.0,
    strafe: 0.0,
    lift: 0.0,
    yaw: 0.0,
    pitch: 0.0,
    roll: 0.0,
    boost: false,
    gear: false,
    blaster: false,
    missile: false,
    phaser: false,
};

/// From the start: the gear lifted while the nose, on the drone ahead, locks onto it; the blasters into it until it
/// goes down and the lock passes to the farthest drone, near the nose's line, and on into that one, and the first,
/// back by then; a wait while the nose locks on again; the rack fired empty at the lock and reloaded; the phaser on
/// the first drone, back again, until it overheats, held on while it cools and fires again. Then a cruise and a
/// boost, let go; yaw, pitch and roll each way; strafe and lift each way; the retro; the gear lowered, slowing the
/// craft; controls past their range, and controls that are no number.
pub const SCRIPT: [Phase; 28] = [
    (90, UP),
    (260, Controls { blaster: true, ..UP }),
    (250, UP),
    (130, Controls { missile: true, ..UP }),
    (400, UP),
    (300, Controls { phaser: true, ..UP }),
    (60, UP),
    (150, Controls { forward: 1.0, ..UP }),
    (150, Controls { forward: 1.0, boost: true, ..UP }),
    (90, Controls { forward: 1.0, ..UP }),
    (40, Controls { yaw: 1.0, ..UP }),
    (40, Controls { yaw: -1.0, ..UP }),
    (40, Controls { pitch: 1.0, ..UP }),
    (40, Controls { pitch: -1.0, ..UP }),
    (40, Controls { roll: 1.0, ..UP }),
    (40, Controls { roll: -1.0, ..UP }),
    (30, UP),
    (40, Controls { strafe: 1.0, ..UP }),
    (40, Controls { strafe: -1.0, ..UP }),
    (40, Controls { lift: 1.0, ..UP }),
    (40, Controls { lift: -1.0, ..UP }),
    (90, Controls { forward: -1.0, ..UP }),
    (30, UP),
    (60, Controls { forward: 1.0, ..UP }),
    (150, Controls { forward: 0.6, gear: true, ..UP }),
    (60, Controls { gear: true, ..UP }),
    (20, Controls { forward: 7.0, strafe: -3.0, yaw: 40.0, pitch: -2.0, roll: 1.5, gear: true, ..UP }),
    (10, Controls { forward: f64::NAN, lift: f64::INFINITY, yaw: f64::NAN, roll: f64::NEG_INFINITY, gear: true, ..UP }),
];

/// The world after each tick of the script.
#[must_use]
pub fn run() -> Vec<World> {
    let mut world = start();
    let mut run = Vec::new();
    for (ticks, controls) in &SCRIPT {
        for _ in 0..*ticks {
            world = step(&world, controls);
            run.push(world);
        }
    }
    run
}

/// How many worlds the sweep draws, each stepped once, after its rows at the edges.
pub const SWEEP_CASES: usize = 64;
/// The seed the sweep's numbers come from, so every run draws the same.
const SWEEP_SEED: u64 = 0x4667_6c69_6768_0001;
/// What a place's numbers are drawn up to: tiny, about the craft, about the drones' field, past it, and far out.
const PLACES: [f64; 6] = [1e-6, 1.0, 50.0, 300.0, 1e4, 1e9];
/// What a velocity is drawn up to: none, a drift, a cruise, a boost, a missile, and far past any.
const SPEEDS: [f64; 6] = [0.0, 1.0, 45.0, 80.0, 120.0, 1e4];
/// What a rate is drawn up to, radians a second: none, gentle, a full turn's, and far past any.
const RATES: [f64; 4] = [0.0, 0.5, 2.6, 100.0];
/// What an axis is drawn up to: none, pushes ever smaller, the deadzone's edge, the whole range, and past it.
const AXES: [f64; 8] = [0.0, 1e-310, 1e-3, DEADZONE, 0.2, 1.0, 1.0, 4.0];
/// What a flag's number is drawn from: let go, held, at a half and a hair over it, and no number.
const FLAGS: [f64; 6] = [0.0, 1.0, 1.0, 0.5, 0.500_000_000_000_000_1, f64::NAN];

/// The sweep: rows at the edges where the flight compares, then worlds and controls drawn from a fixed seed, so a
/// change to how it treats a world anywhere, at any speed or turn, moves the fingerprint too.
#[must_use]
pub fn sweep() -> Vec<(World, Controls)> {
    let mut draw = Draw(SWEEP_SEED);
    let mut sweep = edges();
    sweep.extend((0..SWEEP_CASES).map(|_| draw.case()));
    sweep
}

/// Numbers drawn from SplitMix64, a small generator whose numbers are the same on every machine.
#[derive(Debug)]
struct Draw(u64);

impl Draw {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut mixed = self.0;
        mixed = (mixed ^ (mixed >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        mixed = (mixed ^ (mixed >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        mixed ^ (mixed >> 31)
    }

    /// One of `count` choices.
    fn pick(&mut self, count: usize) -> usize {
        usize::try_from(self.next() % count as u64).unwrap_or(0)
    }

    /// A number from 0 up to 1, exact: the top 53 bits as a float, which holds them whole, over 2^53.
    fn unit(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1_u64 << 53) as f64
    }

    /// One of `scales`, times a number from -1 up to 1.
    fn scaled(&mut self, scales: &[f64]) -> f64 {
        let scale = scales[self.pick(scales.len())];
        scale * (self.unit() * 2.0 - 1.0)
    }

    fn vector(&mut self, scales: &[f64]) -> [f64; 3] {
        [self.scaled(scales), self.scaled(scales), self.scaled(scales)]
    }

    /// A place within `scales` of `from` on each axis.
    fn around(&mut self, from: [f64; 3], scales: &[f64]) -> [f64; 3] {
        let off = self.vector(scales);
        [from[0] + off[0], from[1] + off[1], from[2] + off[2]]
    }

    fn count(&mut self, below: u32) -> u32 {
        u32::try_from(self.pick(below as usize)).unwrap_or(0)
    }

    fn flag(&mut self) -> bool {
        FLAGS[self.pick(FLAGS.len())] > 0.5
    }

    /// A share: none, a half and a hair over it, full, or any between.
    fn share(&mut self) -> f64 {
        [0.0, 0.5, 0.5_f64.next_up(), 1.0, self.unit()][self.pick(5)]
    }

    /// A drone's slot, or none, as often as one.
    fn slot(&mut self) -> Option<usize> {
        [None, Some(self.pick(TARGETS))][self.pick(2)]
    }

    /// One world and its controls, drawn: the craft anywhere, at any speed, turned any way, mid-turn; drones near it
    /// or at home, some down; and bolts and missiles near the drones.
    fn case(&mut self) -> (World, Controls) {
        let mut world = start();
        let craft = &mut world.craft;
        (craft.place, craft.velocity, craft.rates) = (self.vector(&PLACES), self.vector(&SPEEDS), self.vector(&RATES));
        let turn = [self.scaled(&[1.0]), self.scaled(&[1.0]), self.scaled(&[1.0]), self.scaled(&[1.0])];
        craft.turn = if turn == [0.0; 4] { LEVEL } else { normalised(turn) };
        (craft.gear, craft.doors, craft.heat, craft.overheated) =
            (self.share(), self.share(), self.share(), self.flag());
        (craft.aim, craft.aim_ticks, craft.lock) = (self.slot(), self.count(LOCK_TICKS + 2), self.slot());
        (craft.gun_wait, craft.next_gun) = (self.count(GUN_TICKS + 2), Gun::ALL[self.pick(2)]);
        (craft.missile_wait, craft.open_wait) = (self.count(LAUNCH_TICKS + 2), self.count(OPEN_TICKS + 2));
        (craft.reload, craft.burn_wait, craft.rack) =
            (self.count(RELOAD_TICKS + 2), self.count(BURN_TICKS + 2), self.count(RACK + 1));
        let near = craft.place;
        for target in &mut world.targets {
            if self.pick(2) == 0 {
                target.place = self.around(near, &[5.0, 50.0]);
            }
            target.hp = [0.0, 0.5, 1.0, 6.0, FULL_HP, self.unit() * FULL_HP][self.pick(6)];
            target.wait = if target.hp > 0.0 { 0 } else { self.count(RESPAWN_TICKS + 2) };
        }
        // Bolts and missiles near a drone, so many strike or burst on the step.
        let drones = world.targets;
        for bolt in &mut world.bolts {
            if self.pick(4) == 0 {
                let drone = drones[self.pick(TARGETS)].place;
                let place = self.around(drone, &[2.0, 5.0, 30.0]);
                let (velocity, life, lock) = (self.vector(&SPEEDS), self.count(BOLT_TICKS + 1), self.slot());
                *bolt = Bolt { place, velocity, life, lock };
            }
        }
        for missile in &mut world.missiles {
            if self.pick(2) == 0 {
                let drone = drones[self.pick(TARGETS)].place;
                let place = self.around(drone, &[2.0, 5.0, 30.0]);
                let (velocity, life) = (self.vector(&SPEEDS), self.count(MISSILE_TICKS + 1));
                *missile = Missile { place, velocity, life, lock: self.slot() };
            }
        }
        let (forward, strafe, lift) = (self.scaled(&AXES), self.scaled(&AXES), self.scaled(&AXES));
        let (yaw, pitch, roll) = (self.scaled(&AXES), self.scaled(&AXES), self.scaled(&AXES));
        let (boost, gear, blaster, missile, phaser) = (self.flag(), self.flag(), self.flag(), self.flag(), self.flag());
        (world, Controls { forward, strafe, lift, yaw, pitch, roll, boost, gear, blaster, missile, phaser })
    }
}

/// The world at the start with every drone down and waiting, but for those `kept`.
fn only(kept: &[usize]) -> World {
    let mut world = start();
    for (slot, target) in world.targets.iter_mut().enumerate() {
        if !kept.contains(&slot) {
            *target = Target { hp: 0.0, wait: RESPAWN_TICKS, ..*target };
        }
    }
    world
}

/// The rows at the edges, each a world stepped once: the gear at half down and a hair past, at a speed over its cap;
/// forward at the deadzone and a hair past; thrust at the cruise's cap, and over it after a boost; a gun and a launch
/// a tick from ready and two; the phaser a tick from full heat and a hair short, and overheated a tick from cool and
/// a hair short; a drone a tick from coming back and two; a bolt grazing a drone and passing a hair wide; a drone
/// aimed at a tick from its lock at the lock's reach, and a hair past; a missile at its burst's reach and a hair past;
/// a reload a tick from done and two; a turn a hair off unit length; every bolt's slot taken; a drone a tick from its
/// lock and two; a drone a hair inside the aim's angle and a hair past; a lock a hair inside the angle it is kept in
/// and a hair past; and the axes at the edges of how they are held.
#[must_use]
pub fn edges() -> Vec<(World, Controls)> {
    let with = |change: &dyn Fn(&mut World)| {
        let mut world = start();
        change(&mut world);
        world
    };
    let forward = Controls { forward: 1.0, ..UP };
    let blaster = Controls { blaster: true, ..UP };
    let missile = Controls { missile: true, ..UP };
    let phaser = Controls { phaser: true, ..UP };
    let full_heat = 1.0 - HEAT_UP * TICK_SECONDS;
    let cool = COOLED_AT + COOL * TICK_SECONDS;
    let geared = |world: &mut World, gear: f64| (world.craft.gear, world.craft.velocity) = (gear, [0.0, 30.0, 0.0]);
    let flying = |world: &mut World, speed: f64| (world.craft.gear, world.craft.velocity) = (0.0, [0.0, speed, 0.0]);
    let bolt = |x: f64| Bolt { place: [x, 139.0, 0.0], velocity: [0.0, 190.0, 0.0], life: BOLT_TICKS, lock: None };
    // The one drone up, `far` away and `angle` off the nose to the right, aimed at for `ticks` and locked or not.
    let aimed = |world: &mut World, far: f64, angle: f64, ticks: u32, lock: Option<usize>| {
        *world = only(&[0]);
        world.targets[0].place = [far * libm::sin(angle), far * libm::cos(angle), 0.0];
        (world.craft.aim, world.craft.aim_ticks, world.craft.lock) = (Some(0), ticks, lock);
    };
    let (just_in, just_out) = (1.0 - 1e-9, 1.0 + 1e-9);
    let burst = |world: &mut World, reach: f64| {
        world.targets[0].place = [0.0; 3];
        world.missiles[0] = Missile { place: [0.0, reach, 0.0], velocity: [0.0; 3], life: 9, lock: None };
    };
    let full = |world: &mut World| {
        for (slot, bolt) in world.bolts.iter_mut().enumerate() {
            let life = u32::try_from(BOLTS - slot).unwrap_or(1) + 10;
            *bolt = Bolt { place: [0.0, -500.0, 0.0], velocity: [0.0; 3], life, lock: None };
        }
    };
    let mut edges = Vec::from([
        (with(&|world| geared(world, 0.5)), UP),
        (with(&|world| geared(world, 0.5_f64.next_up())), UP),
        (with(&|world| world.craft.gear = 0.0), Controls { forward: DEADZONE, ..UP }),
        (with(&|world| world.craft.gear = 0.0), Controls { forward: DEADZONE.next_up(), ..UP }),
        (with(&|world| flying(world, CRUISE)), forward),
        (with(&|world| flying(world, BOOST)), forward),
        (with(&|world| world.craft.gun_wait = 1), blaster),
        (with(&|world| world.craft.gun_wait = 2), blaster),
        (with(&|world| (world.craft.doors, world.craft.missile_wait) = (1.0, 1)), missile),
        (with(&|world| (world.craft.doors, world.craft.missile_wait) = (1.0, 2)), missile),
        (with(&|world| world.craft.heat = full_heat), phaser),
        (with(&|world| world.craft.heat = full_heat.next_down()), phaser),
        (with(&|world| (world.craft.heat, world.craft.overheated) = (cool, true)), phaser),
        (with(&|world| (world.craft.heat, world.craft.overheated) = (cool.next_up(), true)), phaser),
        (with(&|world| world.targets[0] = Target { hp: 0.0, wait: 1, ..world.targets[0] }), UP),
        (with(&|world| world.targets[0] = Target { hp: 0.0, wait: 2, ..world.targets[0] }), UP),
        (with(&|world| world.bolts[0] = bolt(TARGET_RADIUS)), UP),
        (with(&|world| world.bolts[0] = bolt(TARGET_RADIUS.next_up())), UP),
        (with(&|world| aimed(world, LOCK_RANGE, 0.0, LOCK_TICKS - 1, None)), UP),
        (with(&|world| aimed(world, LOCK_RANGE.next_up(), 0.0, LOCK_TICKS - 1, None)), UP),
        (with(&|world| burst(world, PROXIMITY)), UP),
        (with(&|world| burst(world, PROXIMITY.next_up())), UP),
        (with(&|world| (world.craft.rack, world.craft.reload) = (3, 1)), UP),
        (with(&|world| (world.craft.rack, world.craft.reload) = (3, 2)), UP),
        (with(&|world| world.craft.turn = [1.0 + 4e-7, 0.0, 0.0, 0.0]), Controls { yaw: 1.0, ..UP }),
        (with(&full), blaster),
        (with(&|world| aimed(world, 100.0, 0.0, LOCK_TICKS - 1, None)), UP),
        (with(&|world| aimed(world, 100.0, 0.0, LOCK_TICKS - 2, None)), UP),
        (with(&|world| aimed(world, 100.0, AIM_ANGLE * just_in, LOCK_TICKS - 1, None)), UP),
        (with(&|world| aimed(world, 100.0, AIM_ANGLE * just_out, LOCK_TICKS - 1, None)), UP),
        (with(&|world| aimed(world, 100.0, KEEP_ANGLE * just_in, 0, Some(0))), UP),
        (with(&|world| aimed(world, 100.0, KEEP_ANGLE * just_out, 0, Some(0))), UP),
    ]);
    for axis in [0.0, 1.0, 1.0 + f64::EPSILON, 1.0 - f64::EPSILON / 2.0, f64::MIN_POSITIVE] {
        let held = Controls { forward: axis, strafe: -axis, lift: axis, yaw: -axis, pitch: axis, roll: -axis, ..UP };
        edges.push((start(), held));
    }
    edges
}

/// The fingerprint of the agreement: every world of the run, tick after tick, then each of the sweep's stepped once,
/// every one's numbers in the layout's order.
#[must_use]
pub fn fingerprint() -> u64 {
    let swept = sweep().into_iter().map(|(world, controls)| step(&world, &controls));
    let floats: Vec<f64> = run().into_iter().chain(swept).flat_map(|world| world.to_floats()).collect();
    fingerprint_of(&floats)
}
