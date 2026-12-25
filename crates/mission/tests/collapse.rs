//! What each strike does to a building, and what is left of it.
mod common;

use common::deployed::{LEVEL, among, at, creature, state, wait};
use common::ground::Solid;
use common::{IDLE, Rig, ticks};
use mission::json::Value;
use mission::ordnance::{ARTILLERY, BARRAGE, BEAM, REARM, STRAFE};
use mission::tables::Kind;
use mission::{Act, Command};

/// A home of two storeys: torn, its upper one is gone, and fallen, it is a stump and a bank of rubble.
const HOME: [Solid; 4] = [
    (3, [0., LEVEL, 12.], [8., 3., 8.], 0.),
    (3, [0., LEVEL + 3., 12.], [8., 3., 8.], 0.),
    (3, [-2., LEVEL, 12.], [4., 2., 7.], 0.),
    (3, [1., LEVEL, 12.], [2., 0.9, 7.], 0.),
];
const STAGES: [i32; 4] = [3, 1, 4, 4];
const LIGHT: [i32; 3] = [24, 7, 0];
const BLOCK: [i32; 3] = [60, 8, 0];

fn town(make: [i32; 3], brought: [u32; 4]) -> Rig {
    among(&HOME, &[(0, &STAGES, make)], brought)
}
/// How far down the building is, and what it has left.
fn building(rig: &Rig) -> Option<(f64, f64)> {
    let state = state(rig);
    let Value::Array(all) = state.get("land")?.get("buildings")? else { return None };
    let one = all.first()?;
    Some((one.get("stage")?.number()?, one.get("left")?.number()?))
}
/// The strike, with the player looking at the home's near wall.
fn call(rig: &mut Rig, piece: u32, seconds: f64) {
    rig.act(&Act::Call { piece });
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    wait(rig, seconds);
}
#[test]
fn one_great_strike_brings_a_home_down() {
    let mut rig = town(LIGHT, [ARTILLERY, STRAFE, BEAM, BARRAGE]);
    assert!(building(&rig).is_none());
    call(&mut rig, ARTILLERY, 8.);
    assert_eq!(building(&rig), Some((2., 0.)));
    let fell = at(&rig, "collapse");
    assert_eq!((fell.len(), fell[0].0), (1, [0., LEVEL, 12.]));
}

#[test]
fn a_block_is_torn_by_the_first_and_falls_to_the_second() {
    let mut rig = town(BLOCK, [ARTILLERY, STRAFE, BEAM, BARRAGE]);
    call(&mut rig, ARTILLERY, 8.);
    let (stage, left) = building(&rig).expect("struck");
    assert!(stage == 1. && (1. ..=30.).contains(&left), "{left}");
    assert_eq!((at(&rig, "torn").len(), at(&rig, "collapse").len()), (1, 0));
    // The jet goes for another, and is back.
    call(&mut rig, ARTILLERY, 0.1);
    rig.command(Command::CancelOrbital);
    rig.run.t += REARM + 1.;
    call(&mut rig, ARTILLERY, 8.);
    assert_eq!(building(&rig), Some((2., 0.)));
}

#[test]
fn the_beam_brings_down_a_home_its_quarry_runs_round_and_the_strafing_run_does_not() {
    for (piece, falls) in [(BEAM, true), (STRAFE, false)] {
        let mut rig = town(LIGHT, [ARTILLERY, STRAFE, BEAM, BARRAGE]);
        call(&mut rig, piece, 1.);
        for second in 0..13 {
            creature(&mut rig, Kind::Husk, if second % 2 == 0 { -4.6 } else { 4.6 }, 12.);
            wait(&mut rig, 1.);
        }
        assert_eq!(!at(&rig, "collapse").is_empty(), falls, "piece {piece}: {:?}", building(&rig));
    }
}

#[test]
fn a_mission_with_buildings_in_it_steps_the_same_twice() {
    let runs = [0, 1].map(|_| {
        let mut rig = town(BLOCK, [ARTILLERY, STRAFE, BEAM, BARRAGE]);
        for x in -3..4 {
            creature(&mut rig, Kind::Husk, f64::from(x) * 3., 2.);
        }
        call(&mut rig, BARRAGE, 1.);
        for _ in 0..ticks(24.) {
            rig.tick(IDLE);
        }
        rig.run.state_json()
    });
    assert!(runs[0].contains(r#""buildings":[{"#));
    assert_eq!(runs[0], runs[1]);
}
