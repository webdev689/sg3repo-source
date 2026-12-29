//! Which soldier whoever looks for one finds, and how the squad gets to whoever is down.
use super::*;
use crate::foes::navigation::RADIUS;
use crate::land::ground;
use crate::operation::Operation;
use crate::vehicle::{Frame, Vehicle};
use crate::{Command, Options};

#[allow(dead_code, reason = "the squad's other tests use the rest of it")]
#[path = "../../tests/common/field.rs"]
pub(super) mod field;

#[test]
fn the_nearest_on_their_feet_is_found_the_first_of_two_as_near_and_the_player_where_nobody_stands() {
    let mut run = Run::at_title(None, Options::default(), 1);
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    run.deploy(land, sortie);
    run.muster(&Kits { mates: field::kits(2), ..Kits::default() });
    (run.player.x, run.player.z) = (10., 0.);
    for (mate, x) in run.squad.as_mut().expect("a squad").mates.iter_mut().zip([-10., 10.]) {
        (mate.body.x, mate.body.z) = (x, 0.);
    }
    // Who is found from between them: 0 is the player, and the squadmates come after.
    let found = |run: &Run| {
        let (found, squad) = (run.soldier_by([0.; 2]), run.squad.as_ref().expect("a squad"));
        let mut everyone = core::iter::once(&run.player).chain(squad.mates.iter().map(|mate| &mate.body));
        everyone.position(|body| core::ptr::eq(body, found)).expect("one of them")
    };
    assert_eq!(found(&run), 0);
    run.player.x = 10.01;
    assert_eq!(found(&run), 1);
    run.drop_mate(0);
    assert_eq!(found(&run), 2);
    run.drop_mate(1);
    assert_eq!(found(&run), 0);
    run.dead = true;
    assert_eq!(found(&run), 0);
}

#[test]
fn whoever_is_killed_alone_in_the_middle_of_a_throw_is_through_with_it() {
    let mut run = Run::at_title(None, Options::default(), 1);
    run.pose(crate::parts::Action::Frag);
    run.act = 0.5;
    run.drop_player();
    assert!(run.dead);
    assert_eq!(run.action, crate::parts::Action::Idle, "a throw ends with whoever was throwing");
}

/// Kestrel and Marlow on the squad tests' own field, each with a Jovian.
fn two_commanders() -> Run {
    use crate::profile::Profile;
    use crate::tables::Gun;
    use crate::worlds::Worlds;
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    let mut profile = Profile::new_file();
    profile.starter = Some(Gun::Jovian);
    let kit = Loadout::new(Gun::Jovian, 0, 0);
    let manifest = Manifest {
        commanders: ["Kestrel", "Marlow"]
            .into_iter()
            .map(|alias| {
                let mut profile = profile.clone();
                profile.alias = alias.into();
                Commander { profile, kit, options: Options::default() }
            })
            .collect(),
        mates: Vec::new(),
        soldiers: Vec::new(),
        cargo: None,
        worlds: Worlds::default(),
    };
    Run::company(land, sortie, &manifest, 7).expect("two commanders")
}

#[test]
fn the_hud_and_the_last_tick_board_the_same_bodies_above_the_pad() {
    use crate::extraction::CIRCLE;
    use crate::json::{Value, parse};
    let mut run = two_commanders();
    let [x, z] = field::EXIT;
    let exit = run.operation.as_mut().expect("mission").exit_mut();
    exit.unlock();
    exit.call();
    assert!(!exit.tick(45.));
    [run.player.x, run.player.z, run.player.motion.height] = [x, z, 14.];
    let other = &mut run.squad.as_mut().expect("squad").mates[0].body;
    [other.x, other.z, other.motion.height] = [x + CIRCLE, z, 13.99];
    let state = parse(&run.state_json()).expect("snapshot");
    assert_eq!(state.get("p").and_then(|body| body.get("inRing")), Some(&Value::Bool(false)));
    let Some(Value::Array(mates)) = state.get("squad").and_then(|team| team.get("mates")) else { panic!("no mates") };
    assert_eq!(mates[0].get("p").and_then(|body| body.get("inRing")), Some(&Value::Bool(true)));
    assert!(run.board(x, z, CIRCLE));
    let squad = run.squad.as_ref().expect("squad");
    assert!(!squad.out && squad.mates[0].out);
}

#[test]
fn what_another_commander_has_left_and_would_roll_next_is_in_the_fingerprint() {
    let run = two_commanders();
    let changes: [fn(&mut Own); 5] = [
        |own| own.random.state ^= 1,
        |own| own.scatter.state ^= 1,
        |own| own.frags += 1,
        |own| own.kills += 1,
        |own| own.ammo[0].1 -= 1,
    ];
    for (number, change) in changes.into_iter().enumerate() {
        let mut other = run.clone();
        change(other.squad.as_mut().expect("squad").commanders_mut().next().expect("another"));
        assert_ne!(other.fingerprint(), run.fingerprint(), "change {number}");
    }
}

#[test]
fn a_guest_rifle_trace_is_visual_but_the_ai_taking_over_can_still_wake_a_patrol() {
    use crate::tables::Gun;
    let mut run = two_commanders();
    let idle = crate::Input { held: crate::events::Held::default(), look: None, acts: Vec::new() };
    run.tick_company([Some(&idle), Some(&idle), None, None]);
    let trace =
        |born| Some(Trace { x: 3., y: 1., z: 8., born, beam: false, kind: Gun::Jovian, impact: false, organic: false });
    run.squad.as_mut().expect("squad").mates[0].trace = trace(run.t);
    assert_eq!(run.mates_shots().count(), 0);
    run.tick_company([Some(&idle), None, None, None]);
    run.squad.as_mut().expect("squad").mates[0].trace = trace(run.t);
    assert_eq!(run.mates_shots().count(), 1);
}

/// Where a squad's commander lies in the tests of who brings them back.
const LIES: [f64; 2] = [-20., 100.];

/// The player down on something `high` that takes up `size` of the ground, with `count` squadmates by it. The stair,
/// where the map has one, leads nowhere near.
fn down_on(size: [f64; 2], high: f64, count: usize, stair: bool) -> Run {
    let [x, z] = LIES;
    let mut solids = vec![(0, [x, 11., z], [size[0], high + 1., size[1]], 0.)];
    if stair {
        solids.push((4, [120., 12., 60.], [2.4, 3.2, 5.6], 0.));
    }
    let mut run = Run::at_title(None, Options::default(), 1);
    let mut land = field::land(&solids);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    run.deploy(land, sortie);
    run.muster(&Kits { mates: field::kits(count), ..Kits::default() });
    for (n, mate) in run.squad.as_mut().expect("a squad").mates.iter_mut().enumerate() {
        (mate.body.x, mate.body.z) = (x - size[0] * 0.5 - 4., z + n as f64 * 1.5);
    }
    (run.player.x, run.player.z) = (x, z);
    run.player.motion = crate::traversal::Motion::standing(12. + high);
    run.player.y = 12. + high + 1.61;
    run.drop_player();
    run
}

/// Seconds until the player is up again, with no enemy about.
fn up_after(run: &mut Run, most: usize) -> Option<f64> {
    let idle = crate::Input { held: crate::events::Held::default(), look: None, acts: Vec::new() };
    (0..60 * most).find_map(|tick| {
        run.host.clear();
        run.tick(&idle);
        let _ = run.drain();
        (!run.fallen()).then(|| tick as f64 / 60.)
    })
}

/// Seconds until a squadmate who starts from `mate` has come to the player at `me`, on ground with these on it, and has
/// nothing solid between them.
fn comes_after(solids: &[ground::Solid], cars: &[Vehicle], me: [f64; 2], mate: [f64; 2]) -> Option<f64> {
    came(solids, cars, me, mate, false)
}

/// The player at `me` and one squadmate at `mate`, on a field with `solids` and `cars` on it.
fn two(solids: &[ground::Solid], cars: &[Vehicle], me: [f64; 2], mate: [f64; 2]) -> Run {
    let mut run = Run::at_title(None, Options::default(), 1);
    let mut land = field::land(solids);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    run.deploy(land, sortie);
    run.muster(&Kits { mates: field::kits(1), ..Kits::default() });
    run.vehicles.extend_from_slice(cars);
    (run.player.x, run.player.z) = (me[0], me[1]);
    let body = &mut run.squad.as_mut().expect("a squad").mates[0].body;
    (body.x, body.z) = (mate[0], mate[1]);
    run
}

/// The same as `comes_after`, where they may have to go `through` a hull.
fn came(solids: &[ground::Solid], cars: &[Vehicle], me: [f64; 2], mate: [f64; 2], through: bool) -> Option<f64> {
    let mut run = two(solids, cars, me, mate);
    let idle = crate::Input { held: crate::events::Held::default(), look: None, acts: Vec::new() };
    (0..60 * 40).find_map(|tick| {
        run.host.clear();
        run.tick(&idle);
        let _ = run.drain();
        let mate = run.body(1).expect("a squadmate");
        let at = [mate.x, mate.z];
        let inside = |car: &&Vehicle| car.covers(at[0], at[1], 0.);
        assert!(through || !cars.iter().any(|car| inside(&car)), "in a hull at {at:?}");
        (apart(at, me) < 7. && run.land.as_ref()?.straight(at, me, RADIUS)).then(|| tick as f64 / 60.)
    })
}

#[test]
fn a_squadmate_rounds_the_end_of_a_thin_wall_on_a_long_way() {
    for (yaw, end) in [(0., 10.3), (0., 10.7), (-0.27, 10.5), (-0.4, 10.5), (-0.55, 10.5)] {
        let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
        let wall = (0, [end - 80. * cos, 12., 50. + 80. * sin], [160., 3., 0.3], yaw);
        let me = [-50. - 20. * yaw, 38. + 60. * sin];
        for mate in [[-6., 51.], [-5., 52.], [-6., 58.]] {
            let after = comes_after(&[wall], &[], me, mate);
            assert!(after.is_some_and(|after| after < 25.), "from {mate:?} round a wall to {end}, {yaw}: {after:?}");
        }
    }
}

#[test]
fn a_squadmate_goes_round_a_parked_vehicle() {
    for (frame, yaw) in [(Frame::Panther, 0.), (Frame::Panther, 1.571), (Frame::Meerkat, 0.6), (Frame::Mastiff, 0.)] {
        // On the trail of somebody far off, and between two near each other.
        for (away, by) in [(60., 11.), (24., 7.)] {
            let car = Vehicle::new(900, frame, None, [0., 12., 40.], yaw);
            let after = comes_after(&[], &[car], [0., 40. - away * 0.5], [0., 40. + away * 0.5]);
            assert!(after.is_some_and(|after| after < by), "round a {frame:?} turned {yaw}, from {away} m: {after:?}");
        }
    }
    // One side of it is shut by a wall, or by another, or both are. Two may have room between them.
    let car = |id, x| Vehicle::new(id, Frame::Panther, None, [x, 12., 40.], 0.);
    let wall = |x: f64| (0, [x, 12., 40.], [1., 3., 14.], 0.);
    for (solids, cars) in [
        (vec![wall(2.2)], vec![car(900, 0.)]),
        (vec![wall(-2.2)], vec![car(900, 0.)]),
        (vec![], vec![car(900, 0.), car(901, 3.)]),
        (vec![], vec![car(900, 0.), car(901, -3.)]),
        (vec![], vec![car(900, 0.), car(901, 3.), car(902, -3.)]),
        (vec![], vec![car(900, -1.8), car(901, 1.8)]),
    ] {
        let after = comes_after(&solids, &cars, [0., 25.], [0., 55.]);
        assert!(after.is_some_and(|after| after < 11.), "{solids:?} {:?}: {after:?}", cars.len());
    }
}

#[test]
fn a_squadmate_goes_round_a_parked_vehicle_however_long_they_stood_before_and_however_slow_they_walk() {
    let idle = crate::Input { held: crate::events::Held::default(), look: None, acts: Vec::new() };
    let car = Vehicle::new(900, Frame::Panther, None, [3.1, 12., 40.], 0.);
    for (stood, low) in [(8, false), (0, true), (8, true)] {
        let mut run = two(&[], &[car], [0., 55.], [0., 52.]);
        let after = (0..60 * 40).find(|&tick| {
            if tick == 60 * stood {
                run.player.z = 27.;
            }
            run.player.motion.low = low;
            run.host.clear();
            run.tick(&idle);
            let _ = run.drain();
            let mate = run.body(1).expect("a squadmate");
            assert!(!car.covers(mate.x, mate.z, 0.), "in the hull at {tick}, stood {stood} s, low: {low}");
            tick > 60 * stood && mate.z < 34.
        });
        assert!(after.is_some(), "never came by, stood {stood} s, low: {low}");
    }
}

#[test]
fn a_squadmate_gets_by_a_vehicle_that_fills_the_only_way() {
    // It stands in a gap of a wall far too long to go round, with less room on either side than a soldier needs.
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        for room in [0.1, 0.5] {
            let out = frame.size()[0] + room + 30.;
            let wall = |x: f64| (0, [x, 12., 40.], [60., 3., 6.], 0.);
            let car = Vehicle::new(900, frame, None, [0., 12., 40.], 0.);
            let after = came(&[wall(-out), wall(out)], &[car], [0., 25.], [0., 55.], true);
            assert!(after.is_some_and(|after| after < 20.), "by a {frame:?} with {room} m beside it: {after:?}");
        }
    }
}

#[test]
fn nobody_s_place_by_the_player_is_under_a_hull() {
    let mut run = down_on([1.6, 1.6], 1.5, 3, false);
    let me = [60., 12., 60.];
    let free = |run: &Run| (0..MOST).filter_map(|n| mind::beside(run, me, 0., n)).collect::<Vec<_>>();
    let open = free(&run);
    for (id, at) in open.iter().enumerate() {
        run.vehicles.push(Vehicle::new(900 + id as u32, Frame::Meerkat, None, [at[0], 12., at[1]], 0.));
    }
    let taken = free(&run);
    assert_eq!(open.len(), MOST);
    let under = |at: &[f64; 2]| run.vehicles.iter().any(|car| car.covers(at[0], at[1], 0.3));
    assert!(!taken.is_empty() && !taken.iter().any(under), "{taken:?}");
}

#[test]
fn whoever_goes_down_on_top_of_something_is_brought_back_from_beside_it() {
    // A crate, a container low and stacked, and a roof whose middle is out of reach from beside it.
    for (size, high) in [([1.6, 1.6], 1.5), ([2.4, 6.], 0.9), ([2.4, 6.], 3.), ([9., 9.], 4.)] {
        for (count, stair) in [(1, false), (3, true)] {
            let after = up_after(&mut down_on(size, high, count, stair), 25);
            assert!(after.is_some(), "{high} m up on {size:?}, with {count} beside it and a stair elsewhere: {stair}");
        }
    }
}

#[test]
fn a_squadmate_goes_round_a_long_wall_and_reaches_nobody_through_it() {
    let ([x, z], idle) = (LIES, crate::Input { held: crate::events::Held::default(), look: None, acts: Vec::new() });
    for long in [30., 60., 120.] {
        let mut run = down_on([long, 0.5], 3., 1, false);
        (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (x, z - 1.75, 12., 13.61);
        let mate = &mut run.squad.as_mut().expect("a squad").mates[0].body;
        (mate.x, mate.z) = (x, z + 1.75);
        let mut ticks = 0;
        while run.fallen() {
            assert!(ticks < 60 * 40, "nobody ever got to them round {long} m");
            ticks += 1;
            run.host.clear();
            run.tick(&idle);
            let _ = run.drain();
            let squad = run.squad.as_ref().expect("a squad");
            let off = apart(squad.mates[0].at(), [run.player.x, run.player.z]);
            assert!(
                !squad.busy(1) || off <= rules::recovery::REACH,
                "sees to them from {off} m through {long} m of wall"
            );
        }
    }
}

#[test]
fn with_no_revive_left_whoever_lies_up_on_something_is_taken_down_and_carried() {
    let idle = crate::Input { held: crate::events::Held::default(), look: None, acts: Vec::new() };
    for (size, high) in [([1.6, 1.6], 0.9), ([2.4, 6.], 3.), ([9., 9.], 4.)] {
        let mut run = down_on(size, high, 1, false);
        let squad = run.squad.as_mut().expect("a squad");
        (squad.charges, squad.mates[0].errand) = (0, Some(0));
        for _ in 0..60 * 15 {
            run.host.clear();
            run.tick(&idle);
            let _ = run.drain();
        }
        let squad = run.squad.as_ref().expect("a squad");
        let up = [run.player.motion.height, squad.mates[0].body.motion.height];
        assert!(squad.carries(1) && up == [12.; 2], "from {high} m up on {size:?}: at {up:?}");
    }
}

#[test]
fn a_squadmate_under_whoever_lies_upstairs_goes_up_to_them_by_the_stairs() {
    use crate::destruction::field::Kind as Solid;
    use crate::land::vertical::tests::tower;
    // On the second floor, and on a counter that stands there.
    for (counter, feet) in [(false, 6.4), (true, 7.4)] {
        let mut run = down_on([1.6, 1.6], 1.5, 1, false);
        let mut land = tower(0.);
        if counter {
            assert!(land.field.register([2.5, 6.9, -3.72], [1.6, 1., 1.25], 0., Solid::Shell));
        }
        run.stand_on(land);
        (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (2.5, -3.72, feet, feet + 1.61);
        let mate = &mut run.squad.as_mut().expect("a squad").mates[0].body;
        (mate.x, mate.z, mate.motion.height, mate.y) = (2.5, -3.72, 0., 1.61);
        let mut seconds = 0.;
        while run.fallen() {
            assert!(seconds < 40., "nobody ever got to them");
            seconds += crate::tick::DT;
            run.t += crate::tick::DT;
            run.chart();
            run.tick_squad(false, crate::tick::DT);
            let mate = run.body(1).expect("a squadmate");
            let below = mate.motion.height < 6.;
            let kneels = run.squad.as_ref().expect("a squad").busy(1);
            assert!(!(below && kneels), "sees to them through a floor, from {}", mate.motion.height);
        }
    }
}

#[test]
fn a_place_held_upstairs_is_gone_back_to_upstairs() {
    use crate::conquest::tests::{deployed, land, orders};
    use crate::land::vertical::tests::tower;
    use crate::tick::DT;
    let mut run = deployed(&mut land(5), &orders(7, 1, true));
    run.stand_on(tower(0.));
    (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (2.3, -3.6, 6.4, 8.01);
    run.muster(&Kits { mates: field::kits(1), ..Kits::default() });
    let mate = &mut run.squad.as_mut().expect("a squad").mates[0].body;
    (mate.x, mate.z, mate.motion.height, mate.y) = (2.6, -3.6, 6.4, 8.01);
    assert!(run.squad_command(Command::HoldPosition));
    // The player falls at the foot of the stairs, and is brought back from there.
    (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (0., 4.6, 0., 1.61);
    run.drop_player();
    let mut feet = [6.4; 2];
    for _ in 0..60 * 50 {
        run.t += DT;
        run.chart();
        run.tick_squad(false, DT);
        let now = run.body(1).expect("the squadmate").motion.height;
        feet = [crate::maths::min(feet[0], now), now];
    }
    assert!(!run.fallen() && feet[0] < 0.1, "never came down: {feet:?}");
    assert!((feet[1] - 6.4).abs() < 0.01, "holds another floor: {feet:?}");
}

#[test]
fn a_squadmate_beside_whoever_is_down_takes_over_from_the_one_on_their_way() {
    let mut run = down_on([1.6, 1.6], 0., 2, false);
    let [x, z] = LIES;
    let squad = run.squad.as_mut().expect("a squad");
    for (mate, away) in squad.mates.iter_mut().zip([20., 1.2]) {
        (mate.body.x, mate.body.z) = (x - away, z);
    }
    squad.mates[0].errand = Some(0);
    run.tick_squad(false, crate::tick::DT);
    let errands =
        |run: &Run| run.squad.as_ref().expect("a squad").mates.iter().map(|mate| mate.errand).collect::<Vec<_>>();
    assert_eq!(errands(&run), [None, Some(0)]);
    // One who is there already keeps it.
    run.squad.as_mut().expect("a squad").mates[0].body.x = x - 1.;
    run.tick_squad(false, crate::tick::DT);
    assert_eq!(errands(&run), [None, Some(0)]);
}

#[test]
fn everybody_near_a_bulwarks_slam_feels_the_ground_shake() {
    use crate::tables::{Kind, LOCK};
    let mut run = two_commanders();
    run.stage.combat = true;
    let me = [run.player.x, run.player.z];
    let boss = run.spawn(Kind::Bulwark, me[0], me[1] - 12., 0.);
    run.host[boss].cool = LOCK;
    // Off to the side, where the blow itself does not reach them.
    run.as_commander(1, |run| (run.player.x, run.player.z) = (me[0] + 9., me[1]));
    for _ in 0..60 * 6 {
        run.t += crate::tick::DT;
        run.pursue(crate::tick::DT);
        if run.shock.is_some() {
            break;
        }
    }
    assert!(run.shock.is_some(), "it never slams");
    let (friend, hp) = run.as_commander(1, |run| (run.shake, run.player.hp));
    assert!(run.shake > 0. && friend > 0. && hp >= 100., "{} and {friend}, who has {hp}", run.shake);
}

#[test]
fn an_outside_dismount_returns_before_holding_and_a_fallen_mate_is_recovered_once() {
    let mut run = Run::at_title(None, Options::default(), 1);
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    run.deploy(land, sortie);
    run.muster(&Kits { mates: field::kits(2), ..Kits::default() });
    let squad = run.squad.as_mut().expect("a squad");
    for mate in &mut squad.mates {
        (mate.body.x, mate.body.z) = (199., 140.);
        mate.order = Order::Hold([mate.body.x, mate.body.motion.height, mate.body.z]);
    }
    // One is down before they can move. The second still has the hold order from their ride.
    run.drop_mate(0);
    let first = run.squad.as_ref().expect("a squad").mates[0].at();
    assert!(first[0] < 196.);
    for _ in 0..180 {
        run.t += crate::tick::DT;
        run.lead_squad(false, crate::tick::DT);
    }
    let squad = run.squad.as_ref().expect("a squad");
    let other = &squad.mates[1];
    assert_eq!(squad.mates[0].at(), first);
    assert!(other.at()[0] <= 196., "{:?}", other.at());
    assert!(matches!(other.order, Order::Hold([x, ..]) if x <= 196.));
}

#[test]
fn changing_hands_outside_keeps_the_clock_until_the_soldier_walks_back_in() {
    let mut run = two_commanders();
    let idle = crate::Input { held: crate::events::Held::default(), look: None, acts: Vec::new() };
    let together = [Some(&idle), Some(&idle), None, None];
    let away = [Some(&idle), None, None, None];
    run.tick_company(together);
    run.seen_by(1, |guest| (guest.player.x, guest.player.z) = (199., 140.));
    for _ in 0..60 {
        run.tick_company(together);
    }
    let ticks = |run: &mut Run| run.seen_by(1, |guest| guest.service.beyond);
    assert_eq!(ticks(&mut run), 60);
    run.tick_company(away);
    assert_eq!(ticks(&mut run), 61);
    run.tick_company(together);
    assert_eq!(ticks(&mut run), 62);
    for _ in 0..90 {
        run.tick_company(away);
    }
    assert!(run.seen_by(1, |guest| guest.player.x < 196. && !guest.fallen()));
    assert_eq!(ticks(&mut run), 0);
}

#[test]
fn disconnecting_at_the_last_tick_does_not_buy_more_time() {
    let mut run = two_commanders();
    let idle = crate::Input { held: crate::events::Held::default(), look: None, acts: Vec::new() };
    let together = [Some(&idle), Some(&idle), None, None];
    run.tick_company(together);
    run.seen_by(1, |guest| (guest.player.x, guest.player.z) = (199., 140.));
    for _ in 0..599 {
        run.tick_company(together);
    }
    assert_eq!(run.seen_by(1, |guest| guest.service.beyond), 599);
    run.tick_company([Some(&idle), None, None, None]);
    assert!(run.seen_by(1, |guest| guest.fallen() && guest.player.x < 196.));
}

fn guardian(solids: &[ground::Solid]) -> Run {
    let mut run = Run::at_title(None, Options::default(), 19);
    let mut land = field::land(solids);
    let mission = Operation::read(&field::orders(1), &mut land).unwrap();
    run.deploy(land, mission);
    run.muster(&Kits { mates: field::kits(1), ..Kits::default() });
    let mate = &mut run.squad.as_mut().unwrap().mates[0];
    mate.body = run.player;
    mate.order = Order::Hold([mate.body.x, mate.body.motion.height, mate.body.z]);
    run.player.x = 5.;
    run.host.clear();
    run.hatch_guardian(3, 0., 138., 0.);
    run.host[0].appearance = 1.;
    run.host[0].t = 1.;
    run
}

#[test]
fn a_squadmate_takes_the_visible_shoulder_and_holds_fire_when_both_are_covered() {
    let mark = |run: &Run| run.squad.as_ref().unwrap().mark(run, 0, &run.host[0]);
    let mut run = guardian(&[(0, [-1., 12., 141.], [1.8, 5., 0.4], 0.)]);
    let (point, part) = mark(&run).unwrap();
    assert_eq!(part, Some(1));
    assert!(point[0] > 0.);
    run.host[0].mask = 2;
    run.host[0].parts[1] = 0.;
    assert_eq!(mark(&run), None);
    run.host[0].mask = 3;
    run.host[0].parts[0] = 0.;
    assert_eq!(mark(&run).unwrap().1, Some(2));
}

#[test]
fn a_squadmate_breaks_both_shoulders_before_hitting_the_core_and_never_skips_a_meter() {
    let mut run = guardian(&[]);
    let mut previous = run.host[0].hp;
    for _ in 0..18_000 {
        run.t += crate::tick::DT;
        run.lead_squad(false, crate::tick::DT);
        let foe = &run.host[0];
        assert_eq!(foe.hp, foe.parts.iter().sum::<f64>());
        assert!(foe.hp <= previous);
        if foe.mask & 3 != 3 {
            assert_eq!(foe.parts[2], 54.);
        }
        previous = foe.hp;
        if foe.hp == 0. {
            assert_eq!(foe.wounds.len(), 2);
            return;
        }
        run.drain();
    }
    panic!("the rifle never finished the stationary guardian, parts {:?}", run.host[0].parts);
}

#[test]
fn two_commanders_in_one_panther_share_the_callers_difficulty_and_one_beam_lane() {
    use crate::flicker::Flicker;
    use crate::tables::Kind;
    use crate::vehicle::{arms::Arms, roam::Roam, seats::Chair};
    let mut run = two_commanders();
    run.host.clear();
    let mut truck = Vehicle::new(73, Frame::Panther, None, [0., 12., 150.], 0.);
    truck.roam = Some(Roam::new(Arms::Rack, 1));
    run.vehicles.push(truck);
    for (seat, chair) in [(0, Chair::Wheel), (1, Chair::Gun)] {
        run.as_commander(seat, |run| {
            run.options.story = seat == 1;
            run.take_gun(truck.id);
            run.gunner.as_mut().expect("a seat").chair = chair;
        });
    }
    for (pad, side) in [(0, -1.), (1, 1.)] {
        let index = run.spawn(Kind::Husk, 0., truck.z + side * 13., 0.);
        let foe = &mut run.host[index];
        foe.flicker = Some(Flicker::new(1847, false));
        foe.prey = pad;
    }
    for _ in 0..120 {
        run.t += crate::tick::DT;
        run.pursue(crate::tick::DT);
    }
    assert_eq!([run.host[0].prey, run.host[1].prey], [0, 1]);
    assert_eq!(truck.hp - run.vehicles[0].hp, 25. * 0.45, "one beam at the caller's reduced damage");
    run.as_commander(0, |run| run.harm(Cause::Claws, 0., truck.z + 3., 13.));
    run.as_commander(1, |run| run.harm(Cause::Claws, 0., truck.z - 3., 13.));
    assert!((truck.hp - run.vehicles[0].hp - (25. + 26.) * 0.45).abs() < 1e-8);
}
