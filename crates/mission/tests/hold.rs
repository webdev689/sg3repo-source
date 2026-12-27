//! The mission to hold a place, on a square one of the tests' own: a wall 160 m across with a gate in each side, and a
//! keep 60 m across in its middle with one in each, thirty metres above the opening's floor.
mod common;

use common::ground::{self, Bytes, Ground, Solid};
use common::{FIRE, IDLE, PLAIN, Rig, ticks};
use mission::hold::{FORM, Hold};
use mission::json::{Value, parse};
use mission::land::Land;
use mission::operation::Operation;
use mission::parts::Status;
use mission::tables::{Kind, Step};
use mission::{Command, Held};

const LEVEL: f64 = 30.;
const WALL: f64 = 80.;
const KEEP: f64 = 30.;
/// The way out, between the two walls.
const EXIT: [f64; 2] = [60., 60.];
/// 2 Alloy.
const FIND: [f64; 2] = [12., -12.];
/// What the machine takes.
const MACHINE: f64 = 1500.;
const USE: Held = Held { interact: true, ..IDLE };

/// Each side of a square wall in two halves, with the gate's opening between them.
fn wall(half: f64) -> Vec<Solid> {
    let long = half - 6.;
    let mut out = Vec::new();
    for side in [-1., 1.] {
        for end in [-1., 1.] {
            let along = end * (6. + long * 0.5);
            out.push((0, [along, LEVEL, side * half], [long, 9., 2.], 0.));
            out.push((0, [side * half, LEVEL, along], [2., 9., long], 0.));
        }
    }
    out
}

fn land() -> Land {
    land_with(&[])
}
fn land_with(more: &[Solid]) -> Land {
    let bytes = ground::bytes(&Ground {
        west: -160,
        north: -160,
        side: 321,
        height: &|_, _| LEVEL,
        flags: &|_, _| 0,
        sides: &[(0., WALL), (90., WALL), (180., WALL), (270., WALL)],
        solids: &[wall(WALL), wall(KEEP), more.to_vec()].concat(),
    });
    Land::read(&bytes).expect("a ground")
}

fn orders(seed: i32, level: i32) -> Vec<u8> {
    let mut out = Bytes::default();
    for value in [FORM, seed, 45, level] {
        out.whole(value);
    }
    // Landed south of the machine and facing south.
    out.metres(0.);
    out.metres(8.);
    out.turn(core::f64::consts::PI);
    for metres in [0., 0., EXIT[0], EXIT[1]] {
        out.metres(metres);
    }
    out.whole(8);
    for (half, inner) in [(WALL, 0), (KEEP, 1)] {
        for (x, z, bearing) in [(0., -half, 0.), (half, 0., 90.), (0., half, 180.), (-half, 0., 270.)] {
            out.metres(x);
            out.metres(z);
            out.turn(f64::to_radians(bearing));
            out.whole(inner);
        }
    }
    // One find, north of the machine.
    out.whole(1);
    out.whole(0);
    out.whole(2);
    out.metres(FIND[0]);
    out.metres(FIND[1]);
    out.0
}

/// On Normal.
fn deployed(seed: i32) -> Rig {
    deployed_at(seed, 1)
}

fn deployed_at(seed: i32, level: i32) -> Rig {
    deployed_on(land(), seed, level)
}

fn deployed_on(mut land: Land, seed: i32, level: i32) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    let hold = Hold::read(&orders(seed, level), &mut land).expect("a hold");
    rig.run.deploy(land, Operation::Hold(hold));
    rig.tick(IDLE);
    rig
}

fn state(rig: &Rig) -> Value {
    parse(&rig.run.state_json()).expect("JSON")
}
fn hold(rig: &Rig) -> Value {
    state(rig).get("hold").expect("a hold").clone()
}
fn text(rig: &Rig, key: &str) -> Option<String> {
    match hold(rig).get(key) {
        Some(Value::Text(text)) => Some(text.clone()),
        _ => None,
    }
}
fn number(value: &Value, key: &str) -> f64 {
    value.get(key).and_then(Value::number).expect(key)
}
fn gate(rig: &Rig, id: usize) -> (String, f64) {
    let Some(Value::Array(gates)) = hold(rig).get("gates").cloned() else { panic!("no gates") };
    let Some(Value::Text(bars)) = gates[id].get("bars") else { panic!("no bars") };
    (bars.clone(), number(&gates[id], "hp"))
}
/// Whether a gate has been called, which every commander is warned by.
fn called(rig: &Rig, id: usize) -> bool {
    let Some(Value::Array(gates)) = hold(rig).get("gates").cloned() else { panic!("no gates") };
    gates[id].get("called").is_some_and(|at| *at != Value::Null)
}
fn machine(rig: &Rig) -> f64 {
    number(hold(rig).get("core").expect("a machine"), "hp")
}
fn stand(rig: &mut Rig, x: f64, z: f64, yaw: f64) {
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.pitch, me.vx, me.vz) = (x, z, yaw, 0., 0., 0.);
    rig.tick(IDLE);
}
/// Ticks with every creature swept away as it comes.
fn swept(rig: &mut Rig, seconds: f64) {
    for _ in 0..ticks(seconds) {
        rig.run.host.clear();
        rig.tick(IDLE);
    }
}

#[test]
fn a_squad_lands_armed_on_the_mission_s_own_ground() {
    let rig = deployed(1);
    assert_eq!(rig.run.step, Step::Operation);
    assert!((rig.run.player.motion.height - LEVEL).abs() < 1e-9);
    assert!(rig.run.gun.is_some());
    assert!(rig.run.can_frag());
    assert_eq!(rig.run.available_support()[1..], [true, true, true]);
    assert_eq!(text(&rig, "phase").as_deref(), Some("ready"));
    assert!(rig.log.saves.is_empty(), "it wrote to the player's file");
}

#[test]
fn creatures_come_in_by_the_gates_and_break_a_machine_no_one_defends() {
    let mut rig = deployed(2);
    // Out of everyone's sight, in a corner between the walls.
    stand(&mut rig, -70., -70., 0.);
    assert!(!(0..8).any(|id| called(&rig, id)), "a warning with nothing to warn of");
    rig.ticks(ticks(58.), IDLE);
    assert!(rig.run.host.is_empty(), "they came before the minute was up");
    assert!((0..8).any(|id| called(&rig, id)), "no one was warned");
    rig.until(200., IDLE, |run| !run.stage.play);
    assert_eq!(text(&rig, "outcome").as_deref(), Some("lost"));
    assert_eq!(machine(&rig), 0.);
    assert!(rig.run.player.hp > 0.);
}

#[test]
fn more_come_the_harder_the_mission_is() {
    let first = |level: i32| {
        let mut rig = deployed_at(2, level);
        stand(&mut rig, -70., -70., 0.);
        rig.ticks(ticks(62.), IDLE);
        rig.run.host.len()
    };
    let counts = [0, 1, 2, 3, 4].map(first);
    assert_eq!(counts[1], 12, "Normal is what every other number here was tried at");
    assert!(counts.windows(2).all(|two| two[0] < two[1]), "{counts:?}");
}

#[test]
fn e_held_shuts_a_gate_whose_bars_stop_bodies_and_not_rounds() {
    let mut rig = deployed(3);
    // By the keep's southern gate, looking out through it.
    stand(&mut rig, 0., KEEP - 1.5, core::f64::consts::PI);
    rig.ticks(ticks(1.), USE);
    assert_eq!(gate(&rig, 6).0, "open", "it shut before its time");
    rig.ticks(ticks(0.3), USE);
    assert_eq!(gate(&rig, 6).0, "shut");
    // Held on, it does not open again.
    rig.ticks(ticks(2.), USE);
    assert_eq!(gate(&rig, 6).0, "shut");
    rig.ticks(ticks(1.5), Held { z: 1., ..IDLE });
    assert!(rig.run.player.z < KEEP, "a soldier walked through the bars");
    rig.run.spawn(Kind::Husk, 0., KEEP + 8., 0.);
    rig.tick(FIRE);
    assert!(rig.run.host[0].hp < 5., "the bars stopped a round");
    rig.run.host.clear();
    rig.ticks(ticks(0.7), USE);
    assert_eq!(gate(&rig, 6).0, "open");
    // Not while someone stands in it.
    stand(&mut rig, 0., KEEP, 0.);
    rig.ticks(ticks(2.), USE);
    assert_eq!(gate(&rig, 6).0, "open");
}

#[test]
fn a_shut_gate_holds_them_until_they_break_it() {
    let mut rig = deployed(4);
    stand(&mut rig, 0., KEEP - 1.5, core::f64::consts::PI);
    rig.ticks(ticks(1.4), USE);
    stand(&mut rig, -70., -70., 0.);
    for n in 0..4 {
        rig.run.spawn(Kind::Husk, -3. + 2. * f64::from(n), KEEP + 14., 0.);
    }
    // No one has seen the soldier, who is behind two walls.
    rig.ticks(ticks(10.), IDLE);
    let (bars, hp) = gate(&rig, 6);
    assert_eq!(bars, "shut");
    assert!(hp < 420., "they never struck it");
    assert!(rig.run.host.iter().all(|foe| foe.z > KEEP), "one is through the bars");
    rig.ticks(ticks(40.), IDLE);
    assert_eq!(gate(&rig, 6).0, "broken");
    assert!(machine(&rig) < MACHINE, "they never went on to the machine");
}

#[test]
fn a_crowd_strikes_the_machine_five_at_a_time() {
    let mut rig = deployed(4);
    stand(&mut rig, -70., -70., 0.);
    for n in 0..24 {
        let turn = f64::from(n) * core::f64::consts::TAU / 24.;
        rig.run.spawn(Kind::Husk, 6. * libm::sin(turn), 6. * libm::cos(turn), 0.);
    }
    let mut most = 0;
    for _ in 0..ticks(10.) {
        rig.tick(IDLE);
        most = most.max(rig.run.host.iter().filter(|foe| foe.status == Status::Attack).count());
    }
    assert_eq!(most, 5);
    assert!(machine(&rig) < MACHINE);
}

#[test]
fn a_creature_turns_on_the_soldier_it_sees() {
    let mut rig = deployed(5);
    stand(&mut rig, 0., 20., core::f64::consts::PI);
    rig.run.spawn(Kind::Husk, 4., 27., 0.);
    rig.until(8., IDLE, |run| run.player.hp < 100.);
    assert!((machine(&rig) - MACHINE).abs() < 1e-9);
}

#[test]
fn the_machine_finished_the_way_out_can_be_called_and_goes_with_whoever_is_in_its_circle() {
    for (inside, outcome) in [(true, "out"), (false, "left")] {
        let mut rig = deployed(6);
        stand(&mut rig, EXIT[0] - 2., EXIT[1], 0.);
        rig.ticks(ticks(1.5), USE);
        let phase = |rig: &Rig| match hold(rig).get("exit").and_then(|exit| exit.get("phase")).cloned() {
            Some(Value::Text(phase)) => phase,
            _ => panic!("no way out"),
        };
        assert_eq!(phase(&rig), "locked", "it was called with the machine still running");
        swept(&mut rig, 360.);
        assert_eq!((text(&rig, "phase").as_deref(), phase(&rig).as_str()), (Some("done"), "ready"));
        rig.ticks(ticks(1.1), USE);
        assert_eq!(phase(&rig), "arriving");
        let whole = |rig: &Rig| number(hold(rig).get("exit").expect("a way out"), "span");
        assert_eq!(whole(&rig), 45.);
        // It counts on whether or not anyone waits.
        stand(&mut rig, 0., 60., 0.);
        swept(&mut rig, 45.);
        assert_eq!((phase(&rig).as_str(), whole(&rig)), ("closing", 15.));
        if inside {
            stand(&mut rig, EXIT[0] + 6., EXIT[1], 0.);
        }
        swept(&mut rig, 15.1);
        assert_eq!(text(&rig, "outcome").as_deref(), Some(outcome));
        assert!(!rig.run.stage.play);
        assert_eq!(rig.log.finished, 1, "the end was not said once");
    }
}

#[test]
fn a_soldier_alone_who_goes_down_has_failed() {
    let mut rig = deployed(7);
    stand(&mut rig, 0., 20., core::f64::consts::PI);
    for n in 0..8 {
        rig.run.spawn(Kind::Husk, -7. + 2. * f64::from(n), 27., 0.);
    }
    rig.until(30., IDLE, |run| run.dead);
    assert_eq!(text(&rig, "outcome").as_deref(), Some("down"));
    assert_eq!(rig.log.defeats, 1);
}

#[test]
fn support_from_the_wrist_lands_there() {
    let mut rig = deployed(8);
    stand(&mut rig, 0., 60., core::f64::consts::FRAC_PI_2);
    // The intro's own strike is no longer among what a mission has.
    rig.command(Command::SelectStrike);
    assert_eq!(rig.run.support.selected, 0);
    rig.command(Command::SelectSupply);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    rig.ticks(ticks(6.), IDLE);
    assert_eq!(rig.log.count("beaconDrop"), 1);
}

#[test]
fn the_same_orders_play_the_same_and_others_do_not() {
    let played = |seed: i32| {
        let mut rig = deployed(seed);
        stand(&mut rig, 0., 60., core::f64::consts::PI);
        rig.ticks(ticks(75.), IDLE);
        rig.run.fingerprint()
    };
    assert_eq!(played(9), played(9));
    assert_ne!(played(9), played(10));
}

#[test]
fn orders_that_do_not_fit_the_ground_are_refused() {
    let read = |bytes: &[u8]| Hold::read(bytes, &mut land()).is_some();
    let good = orders(1, 4);
    assert!(read(&good));
    assert!(!read(&orders(1, 5)), "there is nothing past Grim");
    assert!(!read(&good[..good.len() - 4]));
    assert!(!read(&[good.clone(), vec![0; 4]].concat()));
    // A find past the edge.
    let mut lost = good.clone();
    let end = lost.len();
    lost[end - 8..end - 4].copy_from_slice(&250_000_i32.to_le_bytes());
    assert!(!read(&lost));
    // A landing inside the machine.
    let mut inside = good;
    inside[20..24].copy_from_slice(&0_i32.to_le_bytes());
    assert!(!read(&inside));
}

#[test]
fn a_squadmate_opens_a_shut_gate_to_whoever_is_down_beyond_it_and_no_other() {
    let mut rig = deployed(1);
    rig.run.muster(&mission::squad::Kits { mates: common::field::kits(2), ..Default::default() });
    for (x, z) in [(0., -KEEP - 1.5), (KEEP + 1.5, 0.), (-KEEP - 1.5, 0.), (0., KEEP + 1.5)] {
        stand(&mut rig, x, z, 0.);
        for _ in 0..ticks(1.6) {
            rig.run.host.clear();
            rig.tick(USE);
        }
        swept(&mut rig, 0.2);
    }
    let shut = |rig: &Rig| (4..8).filter(|&id| gate(rig, id).0 == "shut").count();
    assert_eq!(shut(&rig), 4);
    stand(&mut rig, 0., 50., 0.);
    swept(&mut rig, 12.);
    assert_eq!(shut(&rig), 4, "they opened one only to follow");
    rig.run.player.hp = 1.;
    for (id, (east, south)) in (9000..).zip([(0., -1.2), (1.2, 0.), (-1.2, 0.), (0., 1.2)]) {
        let at = rig.run.spawn(Kind::Husk, east, 50. + south, 0.);
        let foe = &mut rig.run.host[at];
        (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (id, 1e6, 1e6, 1., 1.);
    }
    let fell = |rig: &Rig| rig.run.player.hp <= 0.;
    for _ in 0..ticks(6.) {
        rig.run.host.retain(|foe| foe.id >= 9000);
        if !fell(&rig) {
            rig.tick(IDLE);
        }
    }
    assert!(fell(&rig), "none of them ever struck");
    let up = (0..ticks(30.)).any(|_| {
        rig.run.host.clear();
        rig.tick(IDLE);
        !fell(&rig)
    });
    assert!(up, "they were left lying");
    assert_eq!(shut(&rig), 3);
}

#[test]
fn squadmates_wait_clear_of_a_gate_on_the_players_side_of_it() {
    for turn in 0..8 {
        let mut rig = deployed(1);
        rig.run.muster(&mission::squad::Kits { mates: common::field::kits(3), ..Default::default() });
        stand(&mut rig, 0., KEEP - 1.5, f64::from(turn) * core::f64::consts::FRAC_PI_4);
        swept(&mut rig, 5.);
        rig.ticks(ticks(1.3), USE);
        assert_eq!(gate(&rig, 6).0, "shut", "one of them stood in the way, facing {turn}");
        let whole = parse(&rig.run.state_json()).expect("the state parses");
        let Some(Value::Array(mates)) = whole.get("squad").and_then(|squad| squad.get("mates")).cloned() else {
            panic!("no squadmates");
        };
        assert_eq!(mates.len(), 3);
        for mate in mates {
            let z = number(mate.get("p").expect("a body"), "z");
            assert!(z < KEEP, "one was shut out, {z} facing {turn}");
        }
    }
}

#[test]
fn a_creature_on_an_upper_floor_comes_down_its_stairs_to_the_machine() {
    // A house in the keep with a floor over the ground, and its door on the side away from its stairs' foot.
    let (x, high) = (17., LEVEL + 3.);
    let house = [
        (5, [x, LEVEL, 0.], [2.4, 3.2, 5.6], 0.),
        (0, [x, high, -4.8], [8., 0.2, 4.], 0.),
        (0, [x, high, 4.8], [8., 0.2, 4.], 0.),
        (0, [x + 2.6, high, 0.], [2.8, 0.2, 5.6], 0.),
        (0, [x - 2.6, high, 0.], [2.8, 0.2, 5.6], 0.),
        (0, [x - 4., LEVEL, 0.], [0.2, 6.4, 13.6], 0.),
        (0, [x + 4., LEVEL, 0.], [0.2, 6.4, 13.6], 0.),
        (0, [x, LEVEL, -6.8], [8., 6.4, 0.2], 0.),
        (0, [x - 2.4, LEVEL, 6.8], [3.2, 6.4, 0.2], 0.),
        (0, [x + 2.4, LEVEL, 6.8], [3.2, 6.4, 0.2], 0.),
    ];
    for kind in [Kind::Husk, Kind::Skitter] {
        let mut rig = deployed_on(land_with(&house), 1, 1);
        // Nobody it could see.
        stand(&mut rig, EXIT[0], EXIT[1], 0.);
        rig.run.host.clear();
        let index = rig.run.spawn(kind, x + 1., -5.6, 0.);
        let id = rig.run.host[index].id;
        rig.run.host[index].lift = LEVEL + 3.2;
        let there = (0..ticks(60.)).any(|_| {
            rig.run.player.hp = 100.;
            rig.run.host.retain(|foe| foe.id == id);
            rig.tick(IDLE);
            rig.run.host.first().is_some_and(|foe| foe.x * foe.x + foe.z * foe.z < 16. && foe.lift < LEVEL + 0.5)
        });
        let foe = &rig.run.host[0];
        assert!(there, "{kind:?} is at {:?}", [foe.x, foe.lift - LEVEL, foe.z]);
    }
}
