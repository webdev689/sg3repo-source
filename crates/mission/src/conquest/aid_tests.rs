//! Whoever of the squad goes down in a fight for posts: who comes for them, and that they always get there.
use super::tests::{POSTS, begun, built, change, conquest, deployed, height, orders, stand, ticks};
use super::*;
use crate::armory::Loadout;
use crate::events::Held;
use crate::extraction::Phase as Exit;
use crate::operation::Operation;
use crate::profile::Profile;
use crate::soldier::Soldier;
use crate::squad::{Cause, Commander, Kits, Manifest};
use crate::worlds::Worlds;
use crate::{Input, Options};
use alloc::vec;

const NONE: Held = Held {
    x: 0.,
    z: 0.,
    turn: 0.,
    tilt: 0.,
    sprint: false,
    aim: false,
    fire: false,
    interact: false,
    brake: false,
    mend: false,
    orbitals: false,
};
const USE: Held = Held { interact: true, ..NONE };
/// A corner of the ground with no post and nobody near it.
const CORNER: [f64; 2] = [-300., -300.];

/// Down at a place with no squadmate, and the enemy with nobody left to send.
fn lying(land: &mut Land, at: [f64; 2]) -> Run {
    lying_so(land, at, None, true)
}

/// Down at a place with no squadmate, on the ground or as high as `feet`, in a fight that is won or still goes on.
fn lying_so(land: &mut Land, at: [f64; 2], feet: Option<f64>, won: bool) -> Run {
    let mut run = deployed(land, &orders(7, 1, true));
    run.muster(&Kits::default());
    ticks(&mut run, 1, NONE);
    if won {
        change(&mut run, |fight, run| {
            fight.armies[1].strength = 0.;
            run.host.clear();
        });
        ticks(&mut run, 2, NONE);
    }
    assert_eq!(conquest(&run).won.is_some(), won);
    stand(&mut run, at);
    run.player.motion.height = feet.unwrap_or_else(|| run.floor(at[0], at[1]));
    run.harm(Cause::Gunfire, 0., 0., 1000.);
    assert!(run.fallen() && run.ended().is_none());
    run
}

/// Seconds until the player is up again.
fn up(run: &mut Run, most: usize) -> Option<f64> {
    (0..60 * most).find_map(|tick| {
        ticks(run, 1, NONE);
        (!run.fallen()).then(|| tick as f64 / 60.)
    })
}

/// The same, as they look round so fast, radians a second.
fn up_looking(run: &mut Run, most: usize, turns: f64) -> Option<f64> {
    (0..60 * most).find_map(|tick| {
        let seconds = tick as f64 / 60.;
        run.tick(&Input { held: NONE, look: Some((crate::maths::angle(seconds * turns), 0.)), acts: Vec::new() });
        let _ = run.drain();
        (!run.fallen()).then_some(seconds)
    })
}

#[test]
fn a_medic_who_has_begun_is_not_called_off_by_a_squadmate_who_comes_near() {
    let mut run = begun();
    let kit = Loadout::new(Gun::Jovian, 0, 0).expect("a gun");
    run.muster(&Kits { mates: vec![kit], ..Kits::default() });
    ticks(&mut run, 1, NONE);
    let [x, z] = super::tests::LANDING;
    run.stand_in(1);
    stand(&mut run, [x - 45., z]);
    run.player.motion.height = run.floor(x - 45., z);
    run.stand_back();
    stand(&mut run, [x, z]);
    run.player.motion.height = run.floor(x, z);
    change(&mut run, |fight, run| {
        run.host.clear();
        fight.friends.truncate(1);
        let medic = &mut fight.friends[0];
        (medic.x, medic.z, medic.lift) = (x + 6., z - 6., run.floor(x + 6., z - 6.));
    });
    run.harm(Cause::Gunfire, 0., 0., 1000.);
    let after = up(&mut run, 30).expect("nobody ever got to them");
    assert!(after < 6., "{after} s");
}

#[test]
fn nobody_waits_for_a_medic_to_come_by_stairs_that_he_has_no_way_to() {
    let [x, z] = CORNER;
    let ground = height(x, z) + 0.3;
    let slab = |dz: f64| (0, [x, ground + 3., z + dz], [6., 0.2, 2.], 0.);
    let solids = [(4, [x, ground, z], [2.4, 3.2, 5.6], 0.), slab(-3.8), slab(3.8)];
    let mut land = built(5, &solids);
    let up_there = [-3.8, 3.8].map(|dz| [x + 2.3, ground + 3.2, z + dz]).into_iter().find(|&at| land.by_stairs(at));
    let [x, feet, z] = up_there.expect("a landing that the stairs lead up to");
    let mut run = lying_so(&mut land, [x, z], Some(feet), true);
    let after = up(&mut run, 60).expect("nobody ever got to them");
    assert!(after < 12., "{after} s");
}

#[test]
fn whoever_lies_far_from_everyone_is_brought_back_and_the_won_fight_ends() {
    let mut run = lying(&mut super::tests::land(5), CORNER);
    let after = up(&mut run, 60).expect("nobody ever got to them");
    assert!((5.0..14.).contains(&after), "{after} s");
    assert_eq!(conquest(&run).exit.phase, Exit::Ready);
    stand(&mut run, [0., -299.]);
    ticks(&mut run, 70, USE);
    for _ in 0..60 * 180 {
        if run.ended().is_some() {
            break;
        }
        run.player.hp = 100.;
        stand(&mut run, [0., -299.]);
        ticks(&mut run, 1, NONE);
    }
    assert_eq!(run.ended(), Some(true));
}

#[test]
fn a_medic_gets_to_whoever_lies_shut_in_or_up_on_something_and_out_again() {
    let [x, z] = CORNER;
    let ground = height(x, z);
    let wall = |dx: f64, dz: f64, wide: f64, deep: f64| (0, [x + dx, ground - 1., z + dz], [wide, 6., deep], 0.);
    let shut = [wall(0., 2.2, 5.4, 0.8), wall(0., -2.2, 5.4, 0.8), wall(2.3, 0., 0.8, 5.4), wall(-2.3, 0., 0.8, 5.4)];
    let block = [(0, [x, ground - 1., z], [9., 3.4, 9.], 0.)];
    // Something to stand on with room to walk beneath it, and the ground under a road's bridge.
    let canopy = [(0, [x, ground + 3., z], [6., 0.4, 6.], 0.)];
    let bridge = [(8, [x, ground + 4., z], [10., 1., 60.], 0.)];
    let cases = [(&shut[..], None), (&block[..], Some(2.4)), (&canopy[..], Some(3.4)), (&bridge[..], Some(0.))];
    for (solids, up_by) in cases {
        for (stair, won, turns) in [(false, true, 0.), (true, true, 1.5), (true, false, 0.)] {
            // A stair that has nothing to do with them.
            let far = [x + 180., z + 60.];
            let flight = (4, [far[0], height(far[0], far[1]), far[1]], [2.4, 3.2, 5.6], 0.);
            let solids: Vec<_> = solids.iter().copied().chain(stair.then_some(flight)).collect();
            let mut run = lying_so(&mut built(5, &solids), CORNER, up_by.map(|by| ground + by), won);
            let said = format!("{up_by:?} up, a stair on the map: {stair}, won: {won}");
            let after = up_looking(&mut run, 60, turns).unwrap_or_else(|| panic!("nobody ever got to them: {said}"));
            assert!(after < 12., "{after} s: {said}");
            ticks(&mut run, 60 * 12, NONE);
            let land = run.land.as_deref().expect("a land");
            let gone = |foe: &Enemy| apart([foe.x, foe.z], CORNER) > 3.;
            let back = conquest(&run)
                .soldiers(&run, Side::Ours)
                .all(|foe| (foe.lift - land.height(foe.x, foe.z)).abs() < 0.6 && gone(foe));
            assert!(back, "he is left there: {said}");
        }
    }
}

#[test]
fn a_friend_a_long_way_off_whose_page_has_gone_does_not_keep_the_army_from_helping() {
    let mut run = company();
    let idle = Input { held: NONE, look: None, acts: Vec::new() };
    let tick = |run: &mut Run| {
        change(run, |fight, run| {
            run.host.clear();
            fight.armies[1].rest();
        });
        run.tick_company([Some(&idle), None, None, None]);
        let _ = run.said();
    };
    for _ in 0..60 {
        tick(&mut run);
    }
    let [x, z] = conquest(&run).friends.first().map(|foe| [foe.x, foe.z]).expect("somebody of the army");
    run.as_commander(1, |run| stand(run, [x, z - 300.]));
    run.as_commander(0, |run| {
        stand(run, [x + 6., z]);
        run.player.motion.height = run.floor(x + 6., z);
        run.harm(Cause::Gunfire, 0., 0., 1000.);
    });
    let seconds = (0..60 * 60).find_map(|n| {
        tick(&mut run);
        (!run.as_commander(0, |run| run.fallen())).then_some(n as f64 / 60.)
    });
    assert!(seconds.is_some_and(|seconds| seconds < 20.), "up after {seconds:?} s");
}

#[test]
fn a_medic_who_is_killed_on_the_way_is_followed_by_another() {
    let mut run = lying(&mut super::tests::land(5), CORNER);
    ticks(&mut run, 30, NONE);
    let first = |run: &mut Run| {
        let mut id = None;
        change(run, |fight, _| {
            let sent = fight.friends.iter_mut().find(|foe| foe.march.is_some_and(|march| march.patient.is_some()));
            let foe = sent.expect("somebody is on his way");
            foe.hp = 0.;
            id = Some(foe.id);
        });
        id
    };
    let gone = first(&mut run);
    ticks(&mut run, 30, NONE);
    assert_ne!(first(&mut run), gone);
    assert!(up(&mut run, 30).is_some());
}

/// Two commanders in the same fight, with neither army on the field.
fn company() -> Run {
    company_of(Vec::new())
}

fn company_of(soldiers: Vec<Soldier>) -> Run {
    let mut land = super::tests::land(5);
    let operation = Operation::read(&orders(7, 1, true), &mut land).expect("a fight");
    let kit = Loadout::new(Gun::Jovian, 0, 0).expect("a gun");
    let commander = |alias: &str| {
        let mut profile = Profile::new_file();
        profile.alias = alias.into();
        profile.starter = Some(Gun::Jovian);
        Commander { profile, options: Options::default(), kit: Some(kit) }
    };
    let manifest = Manifest {
        cargo: None,
        commanders: vec![commander("Kestrel"), commander("Marlow")],
        mates: Vec::new(),
        soldiers,
        worlds: Worlds::default(),
        minds: Default::default(),
    };
    Run::company(land, operation, &manifest, 7).expect("a Company")
}

fn together(run: &mut Run, seconds: usize) {
    let idle = Input { held: NONE, look: None, acts: Vec::new() };
    for _ in 0..60 * seconds {
        change(run, |fight, run| {
            fight.friends.clear();
            run.host.clear();
            fight.armies.iter_mut().for_each(Army::rest);
        });
        run.tick_company(core::array::from_fn(|seat| (seat < 2).then_some(&idle)));
        let _ = run.said();
    }
}

#[test]
fn a_post_just_taken_supplies_every_commander_and_heals_nobody_who_is_down() {
    for down in [None, Some(0), Some(1)] {
        let mut run = company();
        together(&mut run, 1);
        for seat in 0..2 {
            run.as_commander(seat, |run| {
                (run.frags, run.player.hp) = (0, 60.);
                stand(run, if down == Some(seat) { CORNER } else { POSTS[1].0 });
                if down == Some(seat) {
                    run.harm(Cause::Gunfire, 0., 0., 1000.);
                }
            });
        }
        together(&mut run, 9);
        assert_eq!(conquest(&run).posts[1].holder, Some(Side::Ours));
        for seat in 0..2 {
            let (frags, hp, fallen) = run.as_commander(seat, |run| (run.frags, run.player.hp, run.fallen()));
            assert_eq!(fallen, down == Some(seat));
            if fallen {
                assert_eq!(hp, 0., "supplies are not a revive");
            } else {
                assert!(frags == 2 && hp > 60., "seat {seat} has {frags} frags and {hp} health");
            }
        }
    }
}

#[test]
fn a_won_field_with_no_post_held_still_has_soldiers_sent_to_it() {
    let mut run = begun();
    change(&mut run, |fight, run| {
        fight.posts.iter_mut().for_each(|post| *post = Post::new(post.at, None));
        fight.armies[1].strength = 0.;
        fight.friends.clear();
        run.host.clear();
    });
    for _ in 0..60 * 20 {
        run.player.hp = 100.;
        ticks(&mut run, 1, NONE);
    }
    assert!(conquest(&run).won.is_some());
    assert!(conquest(&run).soldiers(&run, Side::Ours).count() > 0);
}

#[test]
fn a_commander_who_brings_a_repair_tool_has_no_medpatches_and_the_other_sees_it_at_work() {
    let raw = r#"{"handling":"","skill":"","habit":"","conditioning":"","drills":[],"effects":[],"bionics":[],
        "utility":"repairTool"}"#;
    let mender = Soldier::read(&crate::json::parse(raw).expect("JSON")).expect("a soldier");
    let mut run = company_of(vec![Soldier::default(), mender]);
    let slots = |run: &mut Run| {
        core::array::from_fn(|seat| run.as_commander(seat, |run| (run.tool.is_some(), *run.profile.patches())))
    };
    assert_eq!(slots(&mut run), [(false, 3), (true, 0)]);
    // Supplies leave what is in the slot as it is.
    run.as_commander(1, Run::stock_up);
    run.as_commander(1, |run| assert!(!run.short_of_supplies()));
    assert_eq!(slots(&mut run), [(false, 3), (true, 0)]);
    together(&mut run, 1);
    let [x, z] = CORNER;
    let mut car = crate::vehicle::Vehicle::new(900, crate::vehicle::Frame::Panther, None, [x, height(x, z), z], 0.);
    (car.hp, car.running) = (60., true);
    run.vehicles.push(car);
    for seat in 0..2 {
        run.as_commander(seat, |run| stand(run, [x - 2.4, z + 2. * seat as f64]));
    }
    // They take it out, and hold the trigger. The other only holds the trigger, with a gun in hand.
    let fire = Held { fire: true, ..NONE };
    let takes = Input { held: fire, look: Some((0., 0.)), acts: vec![crate::Act::Command(crate::Command::Utility)] };
    let holds = Input { held: fire, look: Some((0., 0.)), acts: Vec::new() };
    for tick in 0..60 * 3 {
        let first = if tick == 0 { &takes } else { &holds };
        run.tick_company(core::array::from_fn(|seat| (seat < 2).then_some(if seat == 1 { first } else { &holds })));
    }
    let hull = run.vehicle(900).expect("it stands").hp;
    assert!((hull - 60. - 0.055 * 165. * 2.4).abs() < 2., "one tool's worth: {hull}");
    assert_eq!(core::array::from_fn(|seat| run.as_commander(seat, |run| run.tool_up())), [false, true]);
    run.as_commander(0, |run| assert!(run.state_json().contains("\"repairing\":true")));
    run.as_commander(1, |run| assert!(!run.state_json().contains("\"repairing\":true")));
}

fn down_wing(run: &mut Run, mates: usize) {
    let kit = Loadout::new(Gun::Jovian, 0, 0).expect("a gun");
    run.muster(&Kits { mates: vec![kit; mates], ..Kits::default() });
    ticks(run, 1, NONE);
    run.stand_in(1);
    run.harm(Cause::Gunfire, 0., 0., 1000.);
    run.stand_back();
    assert!(!run.soldiers()[1].1);
}

#[test]
fn the_army_leaves_a_wing_revival_to_the_squad_and_the_order_still_works() {
    let mut run = begun();
    down_wing(&mut run, 2);
    assert!(run.untended().is_empty(), "no automatic charge for an AI casualty");
    ticks(&mut run, 540, NONE);
    assert!(!run.soldiers()[1].1);
    assert_eq!(run.squad.as_ref().expect("a squad").left(), 4);
    run.squad_command(crate::Command::Revive);
    ticks(&mut run, 480, NONE);
    assert!(run.soldiers()[1].1);
    assert_eq!(run.squad.as_ref().expect("a squad").left(), 3);
}

#[test]
fn a_player_can_help_a_wing_directly_and_a_wipe_still_sends_help_to_the_player() {
    let mut run = begun();
    down_wing(&mut run, 1);
    let at = run.soldiers()[1].0;
    stand(&mut run, at);
    ticks(&mut run, 200, USE);
    assert!(run.soldiers()[1].1);
    assert_eq!(run.squad.as_ref().expect("a squad").left(), 3);
    ticks(&mut run, 220, NONE);
    run.stand_in(1);
    run.harm(Cause::Gunfire, 0., 0., 1000.);
    run.stand_back();
    run.harm(Cause::Gunfire, 0., 0., 1000.);
    assert!(run.fallen());
    assert_eq!(run.untended().iter().map(|patient| patient.0).collect::<Vec<_>>(), [0]);
    assert!((0..2400).any(|_| {
        ticks(&mut run, 1, NONE);
        !run.fallen()
    }));
    assert!(!run.soldiers()[1].1);
    assert_eq!(run.squad.as_ref().expect("a squad").left(), 2);
}

#[test]
fn another_commander_keeps_army_aid_during_a_reconnect() {
    let mut run = company();
    together(&mut run, 1);
    run.as_commander(1, |run| {
        run.harm(Cause::Gunfire, 0., 0., 1000.);
    });
    let idle = Input { held: NONE, look: None, acts: Vec::new() };
    for present in [true, false, true] {
        run.tick_company(core::array::from_fn(|seat| (seat == 0 || seat == 1 && present).then_some(&idle)));
        assert_eq!(run.untended().iter().map(|patient| patient.0).collect::<Vec<_>>(), [1]);
    }
}

#[test]
fn fuel_only_lights_the_commander_on_its_floor() {
    let mut run = company();
    let [x, z] = CORNER;
    let y = run.grade(x, z);
    for (seat, floor) in [y, y + 3.2].into_iter().enumerate() {
        run.as_commander(seat, |run| {
            stand(run, CORNER);
            run.player.motion.height = floor;
            run.player.y = floor + 1.6;
        });
    }
    run.soak([x, y + 3.2, z], [0., 1., 0.], None, 1., 1., 0);
    for _ in 0..6 {
        run.burn_ground(crate::tick::DT);
    }
    let burnt = |run: &mut Run| run.brunt != crate::ordnance::body::Brunt::default();
    assert!(!run.as_commander(0, burnt));
    assert!(run.as_commander(1, burnt));
}

#[test]
fn a_medic_directly_below_a_patient_climbs_before_treating_them() {
    let mut run = begun();
    run.stand_on(crate::land::vertical::tests::tower(0.));
    run.host.clear();
    (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (2.3, -3.6, 6.4, 8.01);
    run.muster(&Kits::default());
    run.back(true);
    run.drop_player();
    let _ = run.spawn(crate::tables::Kind::Soldier, 2.3, -3.6, 0.);
    let mut medic = run.host.pop().expect("soldier");
    let mut gun = medic.rifle.expect("rifle");
    let mut march = March::new(Side::Ours, 0, medic.id);
    march.patient = Some(0);
    medic.march = Some(march);
    for _ in 0..900 {
        run.t += crate::tick::DT;
        run.chart();
        run.march(&mut medic, &mut gun, crate::tick::DT);
        if medic.march.is_some_and(|march| march.tends()) {
            assert!(medic.lift > 6., "medic still below the floor at {}", medic.lift);
            return;
        }
    }
    panic!("medic at {:?}", [medic.x, medic.lift, medic.z]);
}
