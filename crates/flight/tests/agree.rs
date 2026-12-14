//! The flight agrees to the bit wherever it runs: the scripted flight and the sweep move to the fingerprint pinned in
//! `crates/flight/agreed.txt`, which the page's test of the same through WebAssembly holds too.

use flight::agreement::{SCRIPT, SWEEP_CASES, edges, fingerprint, run, sweep};
use flight::craft::{BOOST, CRUISE, GEAR_CAP, JETS};
use flight::weapons::{BOLT_TICKS, RACK};
use flight::{Controls, HitKind, Thrust, World, start, step};

/// The value pinned under `name` in the one file both languages read: lines of a name, a space, then the value.
fn pinned(name: &str) -> &'static str {
    let pins = include_str!("../agreed.txt");
    pins.lines().find_map(|line| line.strip_prefix(name)?.strip_prefix(' ')).expect(name)
}

/// The run's worlds, each after the one before it, with the controls of the phase that stepped it.
fn ticks() -> Vec<(World, World, Controls)> {
    let run = run();
    let phases = SCRIPT.iter().flat_map(|(ticks, controls)| (0..*ticks).map(|_| *controls));
    let before = std::iter::once(start()).chain(run.iter().copied());
    before.zip(run.iter().copied()).zip(phases).map(|((was, is), controls)| (was, is, controls)).collect()
}

#[test]
fn the_scripted_flight_and_the_sweep_move_to_their_pinned_fingerprint() {
    // Both languages' tests hold this value; a change to what the flight does changes it in both, on purpose.
    assert_eq!(format!("{:016x}", fingerprint()), pinned("flight.agreement"));
}

#[test]
fn the_script_lifts_and_lowers_the_gear_cruises_boosts_and_slows_to_the_gears_cap() {
    let ticks = ticks();
    assert!(ticks.iter().any(|(_, is, _)| is.craft.gear == 0.0));
    assert_eq!(ticks.last().map(|(_, is, _)| is.craft.gear), Some(1.0));
    let speeds = || ticks.iter().map(|(_, is, _)| is.craft.speed());
    assert!(speeds().any(|speed| speed == CRUISE), "never cruised at the cap");
    assert!(speeds().any(|speed| speed == BOOST), "never boosted to the cap");
    let bled = ticks.iter().any(|(was, is, controls)| {
        !controls.boost && was.craft.speed() >= BOOST && is.craft.speed() > CRUISE && is.craft.speed() < BOOST
    });
    assert!(bled, "never bled softly from a boost");
    let landing =
        ticks.iter().filter(|(_, is, controls)| controls.gear && controls.forward > 0.0 && is.craft.gear == 1.0);
    assert!(landing.clone().count() > 30 && landing.clone().all(|(_, is, _)| is.craft.speed() < GEAR_CAP + 1.0));
    for thrust in Thrust::ALL {
        assert!(ticks.iter().any(|(_, is, _)| is.craft.thrust == thrust), "never {thrust:?}");
    }
}

#[test]
fn the_script_turns_and_pushes_every_way_and_fires_every_jet() {
    let ticks = ticks();
    let fired = ticks.iter().fold(0, |bits, (_, is, _)| bits | is.craft.jets);
    assert_eq!(fired, (1 << JETS.len()) - 1, "jets never fired: {fired:b}");
    for axis in 0..3 {
        assert!(ticks.iter().any(|(_, is, _)| is.craft.rates[axis] > 1.0), "axis {axis} never turned one way");
        assert!(ticks.iter().any(|(_, is, _)| is.craft.rates[axis] < -1.0), "axis {axis} never turned the other");
    }
    let axes = || SCRIPT.iter().flat_map(|(_, controls)| [controls.forward, controls.yaw, controls.lift]);
    assert!(axes().any(|axis| axis.is_finite() && axis.abs() > 1.0), "no axis past its range");
    assert!(axes().any(|axis| !axis.is_finite()), "no axis that is no number");
}

#[test]
fn the_script_locks_on_shoots_drones_down_with_bolts_empties_and_refills_the_rack_and_overheats_the_phaser() {
    let ticks = ticks();
    let hits = |kind: HitKind| ticks.iter().flat_map(|(_, is, _)| is.hits).filter(|hit| hit.kind == kind).count();
    assert!(hits(HitKind::Spark) >= 10 && hits(HitKind::Blast) >= 2 && hits(HitKind::Burn) > 10, "every hit");
    let downed_by_bolts =
        ticks.iter().any(|(_, is, controls)| controls.blaster && is.hits.iter().any(|hit| hit.kind == HitKind::Down));
    assert!(downed_by_bolts, "no drone shot down by bolts");
    assert!(
        ticks.iter().any(|(_, is, controls)| !controls.blaster && is.hits.iter().any(|hit| hit.kind == HitKind::Down))
    );
    let emptied = ticks.iter().position(|(_, is, _)| is.craft.rack == 0).expect("the rack never emptied");
    assert!(ticks[emptied..].iter().any(|(_, is, _)| is.craft.rack == RACK), "the rack never refilled");
    let lost_lock = ticks.iter().any(|(was, is, _)| {
        was.missiles.iter().zip(&is.missiles).any(|(was, is)| was.lock.is_some() && is.lock.is_none() && is.life > 0)
    });
    assert!(lost_lock, "no missile flew on after its lock went down");
    let hot = ticks.iter().position(|(_, is, _)| is.craft.overheated).expect("the phaser never overheated");
    assert!(ticks[hot..].iter().any(|(_, is, controls)| controls.phaser && !is.craft.overheated), "never cooled");
    let passed =
        ticks.iter().any(|(was, is, _)| matches!((was.craft.lock, is.craft.lock), (Some(a), Some(b)) if a != b));
    assert!(passed, "the lock never passed straight from one drone to another");
    let homing = |slot: usize| ticks.iter().any(|(_, is, _)| is.bolts.iter().any(|bolt| bolt.lock == Some(slot)));
    assert!(homing(0) && homing(5), "no bolts went after each lock");
    let launched = ticks.iter().flat_map(|(_, is, _)| is.missiles).filter(|missile| missile.life > 0);
    assert!(launched.clone().any(|missile| missile.lock == Some(0)), "no missile went after the lock");
}

#[test]
fn the_sweep_draws_every_kind_of_world_and_every_swept_step_is_a_finite_world() {
    let sweep = sweep();
    assert!(sweep.len() > SWEEP_CASES);
    let drawn = &sweep[sweep.len() - SWEEP_CASES..];
    assert!(drawn.iter().filter(|(world, _)| world.craft.place[0].abs() > 1e4).count() > SWEEP_CASES / 8);
    assert!(drawn.iter().any(|(world, _)| world.missiles.iter().any(|missile| missile.lock.is_some())));
    assert!(drawn.iter().any(|(world, _)| world.targets.iter().any(|target| !target.is_live())));
    for (world, controls) in &sweep {
        let next = step(world, controls);
        assert!(next.is_finite(), "{world:?} under {controls:?} steps to {next:?}");
    }
    let struck = drawn.iter().filter(|(world, controls)| step(world, controls).hits[0].kind != HitKind::None).count();
    // A hit fills the first slot first, so a step whose first slot is empty struck nothing.
    assert!(struck > SWEEP_CASES / 8, "too few drawn worlds where anything strikes: {struck}");
}

#[test]
fn the_sweeps_rows_at_the_edges_fall_either_side_of_each() {
    let rows = edges();
    let stepped: Vec<World> = rows.iter().map(|(world, controls)| step(world, controls)).collect();
    let craft = |row: usize| stepped[row].craft;
    assert!(craft(0).speed() > craft(1).speed(), "the gear at half down does not slow it; a hair past does");
    assert_eq!((craft(2).thrust, craft(3).thrust), (Thrust::None, Thrust::Low), "the deadzone");
    assert_eq!(craft(4).speed(), CRUISE);
    assert!(craft(5).speed() > CRUISE && craft(5).speed() < BOOST, "over the cap, softly");
    let bolts = |row: usize| stepped[row].bolts.iter().filter(|bolt| bolt.life > 0).count();
    let missiles = |row: usize| stepped[row].missiles.iter().filter(|missile| missile.life > 0).count();
    assert_eq!((bolts(6), bolts(7), missiles(8), missiles(9)), (1, 0, 1, 0), "a tick from ready, and two");
    let overheated = |row: usize| craft(row).overheated;
    assert_eq!((overheated(10), overheated(11), overheated(12), overheated(13)), (true, false, false, true));
    assert_eq!((stepped[14].targets[0].hp, stepped[15].targets[0].hp), (10.0, 0.0), "back on its wait's last tick");
    assert_eq!((bolts(16), bolts(17)), (0, 1), "a graze strikes; a hair wide passes");
    assert_eq!((craft(18).lock, craft(19).lock), (Some(0), None), "the lock's reach");
    assert_eq!((missiles(20), missiles(21)), (0, 1), "the burst's reach");
    assert_eq!((craft(22).rack, craft(23).rack), (4, 3), "a reload's last tick");
    assert_eq!(stepped[25].bolts.iter().filter(|bolt| bolt.life == BOLT_TICKS).count(), 1);
    assert_eq!((craft(26).lock, craft(27).lock), (Some(0), None), "a tick from the lock, and two");
    assert_eq!((craft(28).lock, craft(29).lock), (Some(0), None), "the aim's angle");
    assert_eq!((craft(30).lock, craft(31).lock), (Some(0), None), "the angle a lock is kept in");
}
