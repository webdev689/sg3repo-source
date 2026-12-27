//! Which soldier whoever looks for one finds, and how the squad gets to whoever is down.
use super::*;
use crate::Options;
use crate::land::ground;
use crate::operation::Operation;

#[allow(dead_code, reason = "the squad's other tests use the rest of it")]
#[path = "../../tests/common/field.rs"]
mod field;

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
    assert_eq!(run.action, crate::parts::Action::Idle, "the page leans the view for as long as a throw lasts");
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
