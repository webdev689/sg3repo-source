//! A commander deployed to a mission's level ground with four pieces of ordnance, and what a test asks of the run.

use super::ground::{self, Building, Ground, Solid};
use super::{IDLE, PLAIN, Rig, ticks};
use mission::json::{Value, parse};
use mission::land::Land;
use mission::ordnance::PIECES;
use mission::stage::Stage;
use mission::tables::Kind;

pub const LEVEL: f64 = 30.;

/// The player 20 m south of where a level throw lands, facing north, with these four pieces brought.
pub fn deployed(solids: &[Solid], brought: [u32; 4]) -> Rig {
    among(solids, &[], brought)
}
/// The same, where some of the solids are buildings.
pub fn among(solids: &[Solid], buildings: &[Building<'_>], brought: [u32; 4]) -> Rig {
    let ground = Ground {
        west: -160,
        north: -160,
        side: 321,
        height: &|_, _| LEVEL,
        flags: &|_, _| 0,
        sides: &[(0., 80.), (90., 80.), (180., 80.), (270., 80.)],
        solids,
    };
    let bytes = ground::built(&ground, buildings);
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.stage =
        Stage { play: true, combat: true, outside: true, field_support: true, mission: 1, ..Stage::default() };
    let mut land = Land::read(&bytes).expect("a ground");
    land.lead(0., 40., 2.);
    rig.run.stand_on(land);
    rig.run.support.calls.brought = brought;
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.pitch) = (0., 40., 0., 0.);
    me.motion.height = LEVEL;
    rig.tick(IDLE);
    rig
}

/// The same as `deployed`, with every piece at a rank.
pub fn ranked(rank: u32, brought: [u32; 4]) -> Rig {
    let mut rig = deployed(&[], brought);
    rig.run.support.calls.ranks = [rank; PIECES];
    rig
}

pub fn state(rig: &Rig) -> Value {
    parse(&rig.run.state_json()).expect("JSON")
}
pub fn wait(rig: &mut Rig, seconds: f64) {
    for _ in 0..ticks(seconds) {
        rig.tick(IDLE);
    }
}
/// A creature that has already come, by its number.
pub fn creature(rig: &mut Rig, kind: Kind, x: f64, z: f64) -> u32 {
    rig.run.spawn(kind, x, z, 0.);
    let foe = rig.run.host.last_mut().expect("a creature");
    (foe.lift, foe.t, foe.appearance) = (LEVEL, 1., 1.);
    foe.id
}
/// Each time the run told of `what`: where, and when.
pub fn at(rig: &Rig, what: &str) -> Vec<([f64; 3], f64)> {
    rig.log.ordnance.iter().filter(|(said, ..)| *said == what).map(|(_, at, born)| (*at, *born)).collect()
}
