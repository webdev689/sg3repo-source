//! A mission's own ground, well away from the opening's map and twenty metres above its floor: the shared systems must
//! work there by what the ground says and never by where the opening's walls, panels and stores are.
mod common;

use common::ground::{self, Ground, Solid};
use common::{FIRE, IDLE, PLAIN, Rig, ticks};
use mission::land::Land;
use mission::maths::{max, min};
use mission::ordnance::ARTILLERY;
use mission::parts::Ordnance;
use mission::stage::Stage;
use mission::tables::{Gun, Kind, Step};
use mission::traversal::Travel;
use mission::{Act, Command, Held};

/// The ground's north-west corner and side, one sample a metre.
const WEST: i32 = 200;
const NORTH: i32 = 300;
const SIDE: i32 = 97;
const LEVEL: f64 = 20.;
/// East of this it climbs three metres in ten. North of the other it is a mountainside.
const FOOT: f64 = 262.;
const CLIFF: f64 = 318.;

fn height(x: f64, z: f64) -> f64 {
    LEVEL + 0.3 * max(0., x - FOOT) + 3. * max(0., CLIFF - z)
}

fn bytes(solids: &[Solid]) -> Vec<u8> {
    ground::bytes(&Ground {
        west: WEST,
        north: NORTH,
        side: SIDE,
        height: &height,
        // The mountainside is closed. South of 380 the ground is paved.
        flags: &|_, z| u8::from(z < CLIFF) + 2 * u8::from(z >= 380.),
        // The mission line runs along z = 390 and 302, x = 204 and 292.
        sides: &[(0., -302.), (90., 292.), (180., 390.), (270., -204.)],
        solids,
    })
}

/// A soldier on the ground with these solids, where the shared systems are all on.
fn on(solids: &[Solid], x: f64, z: f64, yaw: f64) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.stage = Stage {
        play: true,
        combat: true,
        frags: true,
        outside: true,
        field_support: true,
        mission: 1,
        ..Stage::default()
    };
    let mut land = Land::read(&bytes(solids)).expect("a ground");
    land.lead(x, z, 2.);
    rig.run.stand_on(land);
    rig.run.gun = Some(Gun::Crimson);
    rig.run.ammo.retain(|(gun, _)| *gun != Gun::Crimson);
    rig.run.ammo.push((Gun::Crimson, 240));
    rig.run.frags = 1;
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.pitch) = (x, z, yaw, 0.);
    me.motion.height = height(x, z);
    rig.tick(IDLE);
    rig
}

const EAST: f64 = core::f64::consts::FRAC_PI_2;
const RUN: Held = Held { z: 1., sprint: true, ..IDLE };
/// Where a wall stands across the way north, turned a third of a radian.
const TURN: f64 = 0.33;
const WALL: Solid = (0, [230., LEVEL, 340.], [14., 3., 1.], TURN);

fn feet(rig: &Rig) -> f64 {
    rig.run.player.motion.height
}

#[test]
fn a_soldier_walks_up_a_hill_and_down_it_with_their_feet_on_the_ground() {
    let mut rig = on(&[], 250., 350., EAST);
    for way in [EAST, -EAST] {
        rig.run.player.yaw = way;
        for _ in 0..ticks(5.) {
            rig.tick(RUN);
            let me = rig.run.player;
            assert_eq!(me.motion.kind, Travel::Ground, "left the ground at {} {}", me.x, me.z);
            assert!((me.motion.height - height(me.x, me.z)).abs() < 0.02, "{} at {}", me.motion.height, me.x);
            assert!((me.y - me.motion.height - 1.61).abs() < 0.1, "the eye is at {}", me.y);
        }
        let x = rig.run.player.x;
        assert!(if way > 0. { x > FOOT + 10. } else { x < FOOT }, "stopped at {x}");
    }
}

#[test]
fn the_mission_line_can_be_crossed_but_the_mountainside_and_end_of_the_terrain_cannot() {
    let mut rig = on(&[], 240., 326., 0.);
    rig.ticks(ticks(4.), RUN);
    assert!((CLIFF - 0.6..CLIFF + 0.6).contains(&rig.run.player.z), "stood at {}", rig.run.player.z);
    // Along its foot they still walk.
    rig.run.player.yaw = 0.8;
    rig.ticks(ticks(2.), RUN);
    assert!(rig.run.player.x > 244.);
    let mut rig = on(&[], 284., 350., EAST);
    rig.ticks(ticks(4.), RUN);
    assert!((rig.run.player.x - 296.).abs() < 0.001);
    // A terrain fixture without a deployed operation has no timer. Deployed crossings are in perimeter.rs.
    assert!(!rig.run.state_json().contains("\"returnToArea\""));
}

#[test]
fn a_turned_wall_stops_a_body_a_round_and_a_look() {
    let mut rig = on(&[WALL], 230., 348., 0.);
    rig.ticks(ticks(3.), RUN);
    let me = rig.run.player;
    // Its near face is half its depth out along its own way. The soldier slides along it and never through.
    let out = (me.x - 230.) * libm::sin(TURN) + (me.z - 340.) * libm::cos(TURN);
    assert!((0.5..1.2).contains(&out), "stood {out} out from its middle");
    assert!((feet(&rig) - LEVEL).abs() < 0.02);
    let mut rig = on(&[WALL], 230., 348., 0.);
    rig.run.spawn(Kind::Husk, 230., 332., 0.);
    rig.tick(FIRE);
    let trace = rig.run.trace.expect("a round");
    assert!((trace.z - (340. + 0.5 / libm::cos(TURN))).abs() < 0.01, "it met something at {}", trace.z);
    assert!((trace.y - LEVEL - 1.61).abs() < 0.1);
    assert!((rig.run.host[0].lift - LEVEL).abs() < 1e-9);
}

#[test]
fn a_bay_shot_out_lets_a_soldier_through() {
    let mut rig = on(&[(1, [230., LEVEL, 340.], [4., 3., 0.4], TURN)], 230., 345., 0.);
    rig.ticks(ticks(1.5), RUN);
    assert!(rig.run.player.z > 340.);
    let print = |rig: &Rig| rig.run.fingerprint();
    let whole = print(&rig);
    rig.ticks(ticks(3.), FIRE);
    assert!(rig.log.count("crack") > 0, "it never broke");
    assert!(rig.run.state_json().contains("\"land\":{"));
    assert_ne!(print(&rig), whole);
    rig.ticks(ticks(2.), RUN);
    assert!(rig.run.player.z < 336., "still at {}", rig.run.player.z);
}

#[test]
fn a_low_turned_ledge_is_climbed_and_a_deck_overhead_is_walked_under() {
    let mut rig = on(&[(0, [230., LEVEL, 340.], [6., 1.1, 3.], TURN)], 230., 344., 0.);
    rig.ticks(ticks(0.6), Held { z: 1., ..IDLE });
    rig.command(Command::Jump);
    rig.until(3., Held { z: 1., ..IDLE }, |run| (run.player.motion.height - LEVEL - 1.1).abs() < 0.02);
    let mut rig = on(&[(0, [230., LEVEL + 3., 340.], [6., 0.4, 6.], TURN)], 230., 346., 0.);
    for _ in 0..ticks(3.) {
        rig.tick(RUN);
        assert!((feet(&rig) - LEVEL).abs() < 0.02);
    }
    assert!(rig.run.player.z < 334.);
}

#[test]
fn a_frag_bounces_off_a_wall_and_rolls_down_a_hill() {
    let mut rig = on(&[(0, [230., LEVEL, 340.], [30., 6., 1.], 0.)], 230., 346., 0.);
    rig.command(Command::Frag);
    let mut least = f64::INFINITY;
    let mut met = 0;
    for _ in 0..ticks(3.) {
        rig.tick(IDLE);
        if let Some(flying) = &rig.run.frag {
            (least, met) = (min(least, flying.z), flying.hits.len());
            assert!(flying.y > LEVEL, "it sank to {}", flying.y);
        }
    }
    assert!((340.5..341.).contains(&least), "it came to {least}");
    assert!(met > 0);
    assert_eq!(rig.log.count("fragBurst"), 1);
    // Thrown up the hill, it comes back down.
    let mut rig = on(&[], 270., 350., EAST);
    rig.command(Command::Frag);
    let mut path = Vec::new();
    for _ in 0..ticks(3.) {
        rig.tick(IDLE);
        if let Some(flying) = &rig.run.frag {
            assert!(flying.y > height(flying.x, flying.z), "under the hill at {}", flying.x);
            path.push(flying.x);
        }
    }
    let furthest = path.iter().copied().fold(0., max);
    assert!(path.last().expect("a flight") < &(furthest - 0.02), "it never rolled back from {furthest}");
}

#[test]
fn a_strike_lands_on_the_ground_and_digs_only_where_it_can() {
    for (z, digs) in [(360., true), (388., false)] {
        let mut rig = on(&[], 230., z, 0.);
        rig.run.player.pitch = -0.7;
        rig.act(&Act::Call { piece: ARTILLERY });
        rig.tick(IDLE);
        rig.command(Command::Ordnance);
        assert_eq!(rig.run.ordnance, Ordnance::Inbound);
        // The hand has been up since the tick before the throw.
        rig.ticks(142, IDLE);
        let [x, _, z] = rig.run.works.strikes[0].at;
        rig.run.spawn(Kind::Skitter, x, z, 0.);
        rig.until(5., IDLE, |run| run.kills == 1);
        rig.ticks(ticks(1.), IDLE);
        assert_eq!(rig.run.crater_depth(x, z) > 0.1, digs, "at {z}");
    }
}

#[test]
fn creatures_find_the_way_round_a_wall_and_through_the_hole_shot_in_it() {
    // A wall right across the ground, with one way through it far to the west, and a bay near the soldier.
    let solids: [Solid; 3] = [
        (0, [220., LEVEL, 345.], [16., 4., 1.], 0.),
        (1, [230., LEVEL, 345.], [4., 4., 1.], 0.),
        (0, [264., LEVEL, 345.], [64., 30., 1.], 0.),
    ];
    for kind in [Kind::Husk, Kind::Skitter] {
        let mut rig = on(&solids, 230., 352., 0.);
        rig.run.spawn(kind, 230., 336., 0.);
        let mut west = f64::INFINITY;
        for _ in 0..ticks(40.) {
            rig.tick(IDLE);
            let foe = &rig.run.host[0];
            west = min(west, foe.x);
            let floor = foe.leap_floor().unwrap_or(foe.lift);
            assert!((floor - height(foe.x, foe.z)).abs() < 1e-9);
            let rise = if kind == Kind::Skitter { 1.42 } else { 0. };
            assert!((0.0..=rise + 1e-9).contains(&(foe.lift - floor)));
            if rig.run.player.hp < 100. {
                assert!((foe.lift - height(foe.x, foe.z)).abs() < 1e-9, "impact before landing");
                break;
            }
        }
        assert!(rig.run.player.hp < 100., "{kind:?} never came: it is at {} {}", rig.run.host[0].x, rig.run.host[0].z);
        assert!(west < 212.5, "{kind:?} came through the wall at {west}");
        // The bay down, the next comes straight through.
        let mut rig = on(&solids, 230., 352., 0.);
        rig.ticks(ticks(3.), FIRE);
        assert!(rig.log.count("crack") > 0);
        rig.run.spawn(kind, 230., 336., 0.);
        for _ in 0..ticks(12.) {
            rig.tick(IDLE);
            assert!(rig.run.host[0].x > 226., "{kind:?} went round by {}", rig.run.host[0].x);
            if rig.run.player.hp < 100. {
                break;
            }
        }
        assert!(rig.run.player.hp < 100.);
    }
}

#[test]
fn a_kill_on_a_hill_drops_its_loot_where_it_lies() {
    let mut rig = on(&[], 270., 350., EAST);
    rig.run.profile.save = Step::Pad;
    rig.run.stage.set_drops = &[(0, 0)];
    rig.run.player.pitch = 0.2;
    rig.run.spawn(Kind::Husk, 278., 350., 0.);
    rig.until(10., FIRE, |run| run.kills == 1);
    rig.ticks(120, IDLE);
    let state = rig.run.state_json();
    let drops = state.split("\"drops\":[{").nth(1).expect("loot");
    let number = |key: &str| {
        let text = drops.split(&format!("\"{key}\":")).nth(1).expect(key);
        text.split([',', '}']).next().expect(key).parse::<f64>().expect("a number")
    };
    let (x, y, z) = (number("x"), number("y"), number("z"));
    assert!((y - height(x, z)).abs() < 0.6, "it lies at {y}, the ground at {}", height(x, z));
}

#[test]
fn only_a_whole_ground_is_read() {
    let good = bytes(&[WALL]);
    assert!(Land::read(&good).is_some());
    assert!(Land::read(&good[..good.len() - 1]).is_none());
    assert!(Land::read(&[good.clone(), vec![0]].concat()).is_none());
    assert!(Land::read(&[]).is_none());
    let mut other = good;
    other[0] = 9;
    assert!(Land::read(&other).is_none());
}

#[test]
fn two_runs_on_one_ground_agree_and_one_on_another_does_not() {
    let played = |solids: &[Solid]| {
        let mut rig = on(solids, 230., 352., 0.);
        for n in 0..6 {
            rig.run.spawn(Kind::Husk, 220. + 4. * f64::from(n), 330., 0.);
        }
        rig.ticks(ticks(6.), Held { fire: true, x: 0.4, ..IDLE });
        rig.run.fingerprint()
    };
    assert_eq!(played(&[WALL]), played(&[WALL]));
    assert_ne!(played(&[WALL]), played(&[]));
}

/// The page draws each square of the ground as two triangles, split from its north-east corner to its south-west one.
/// Feet set anywhere else would be under it or over it.
#[test]
fn whoever_stands_on_uneven_ground_stands_on_what_is_drawn() {
    // Only this corner of the square is up: the triangle beside it is all the ground there is of it.
    let peak = |x: f64, z: f64| if (x, z) == (301., 401.) { 2. } else { 0. };
    let ground = Ground {
        west: 300,
        north: 400,
        side: 5,
        height: &peak,
        flags: &|_, _| 0,
        sides: &[(0., 900.), (2., 900.), (4., 900.)],
        solids: &[],
    };
    let land = Land::read(&ground::bytes(&ground)).expect("a ground");
    for (x, z, height) in [
        (300.25, 400.25, 0.),
        (300.5, 400.5, 0.),
        (300.75, 400.75, 1.),
        (301., 401., 2.),
        (301.25, 401.25, 1.),
        (301.5, 401.5, 0.),
        (301.75, 401.75, 0.),
        (300.75, 401.25, 1.5),
    ] {
        assert!((land.height(x, z) - height).abs() < 1e-9, "{} at {x}, {z}", land.height(x, z));
    }
}
