//! The distance walked through the wreck controls the approach to each encounter.
//! Traverse the physical deck using ordinary stick input, including each section join.
mod common;

use common::{IDLE, PLAIN, Rig, ticks};
use mission::passages::{RUNS, section};
use mission::traversal::Travel;
use mission::{Command, Held, Step};

#[test]
fn waiting_at_the_wake_site_or_doubling_back_does_not_spend_the_first_encounter() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Search);
    assert_eq!(rig.run.player.z, 430.);
    rig.ticks(ticks(30.), IDLE);
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Search);
    assert!(rig.run.gun.is_none() && rig.run.host.is_empty());
    assert_eq!((rig.log.count("ductLeft"), rig.log.count("ductRight")), (0, 0));
    // The first bend deflects a straight sprint along the wall.
    rig.ticks(ticks(8.), Held { z: 1., sprint: true, ..IDLE });
    let (centre, radius, _) = section(rig.run.player.z).expect("still inside the first corridor");
    assert!((rig.run.player.x - centre).abs() < radius);
    assert!(rig.run.player.z > 379. && rig.run.player.x < -3.);
    assert!(rig.run.host.is_empty());
    // Stop just out of sight. Only a physical crossing should start the crawl.
    let me = &mut rig.run.player;
    (me.x, me.z, me.vx, me.vz) = (0., 303.5, 0., 0.);
    rig.ticks(ticks(4.), IDLE);
    assert!(rig.run.host.is_empty());
    let walk = Held { z: 1., ..IDLE };
    rig.until(1., walk, |run| !run.host.is_empty());
    assert!(rig.run.player.z <= 303. && rig.run.player.z > 302.8);
    let ids = rig.run.host.iter().map(|foe| foe.id).collect::<Vec<_>>();
    assert_eq!(ids.len(), 2);
    rig.ticks(ticks(1.), Held { z: -1., ..IDLE });
    rig.ticks(ticks(4.), IDLE);
    rig.until(2., walk, |run| run.player.z < 302.);
    assert_eq!(ids, rig.run.host.iter().map(|foe| foe.id).collect::<Vec<_>>());
    assert_eq!((rig.log.count("ductLeft"), rig.log.count("ductRight")), (1, 1));
}

/// Isolate traversal from combat. Each stretch begins and ends inside its open throat.
fn lane(index: usize) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start([Step::Search, Step::Breach, Step::Survivors, Step::Survivors][index]);
    if index == 3 {
        rig.at_archive();
        rig.run.route.linked = [true; 2];
    }
    rig.run.host.clear();
    if index == 1 {
        rig.ticks(ticks(15.), IDLE);
        assert!(!rig.run.contact_closed());
    }
    rig.run.player.z = RUNS[index][0].z - 1.;
    rig.run.player.x = 0.;
    rig
}

#[test]
fn four_long_passages_are_physically_walkable_and_follow_the_inclined_deck() {
    assert_eq!(RUNS.len(), 4);
    let mut total = 0.;
    let expected: &[&[&str]] = &[
        &["hullFlex", "looseGlass", "blindTap", "wireSnap", "nestRustle"],
        &["hatchDrag", "looseGlass", "hullFlex"],
        &["wireSnap", "blindTap", "hatchDrag", "nestRustle"],
        &["hullFlex", "blindTap", "wireSnap", "looseGlass", "hullFlex"],
    ];
    for (index, path) in RUNS.iter().enumerate() {
        let mut rig = lane(index);
        rig.log.fx.clear();
        let end = path.last().expect("passage endpoint").z + 1.;
        let mut peak = 0.0_f64;
        let mut length = 0.;
        let mut narrow = false;
        for _ in 0..ticks(68.) {
            let before = rig.run.player;
            if before.z <= end {
                break;
            }
            let (x, _, _) = section(before.z - 0.9).expect("approach");
            let dx = x - before.x;
            let span = libm::hypot(dx, 0.9);
            rig.tick(Held { x: dx / span, z: 0.9 / span, ..IDLE });
            let me = rig.run.player;
            let (centre, radius, y) = section(me.z).expect("corridor");
            let distance = libm::hypot(me.x - before.x, me.z - before.z);
            assert!(distance < 0.08 && (me.x - centre).abs() < radius, "teleport or hull clip in section {index}");
            assert_eq!(me.motion.kind, Travel::Ground);
            assert!((me.motion.height - y).abs() < 1e-8, "incorrect deck at ({}, {})", me.x, me.z);
            if y > peak {
                peak = y;
            }
            narrow |= radius <= 1.6;
            length += distance;
        }
        assert!(rig.run.player.z <= end, "snagged on section {index} at {:?}", rig.run.player);
        assert!(narrow && peak > 1.5 && length > 85., "missing bends or elevation in section {index}");
        let mut cues = Vec::new();
        for &(name, pan, _) in &rig.log.fx {
            if expected.iter().any(|events| events.contains(&name)) {
                assert!((-1.0..=1.).contains(&pan));
                cues.push(name);
            }
        }
        assert_eq!(cues, expected[index], "incorrect sequence of spatial cues on passage {index}");
        total += length;
    }
    assert!((465.0..480.0).contains(&total), "unexpected walk through the opened bays: {total} m");
}

#[test]
fn a_bend_hides_the_far_exit_and_the_hull_stops_shots_at_the_panel() {
    for (index, path) in RUNS.iter().enumerate() {
        let rig = lane(index);
        let z = rig.run.player.z;
        let end = z - path.last().expect("passage endpoint").z - 1.;
        let blocked = rig.run.wall_hit([0., 1.61, z], [0., 0., -1.], end).expect("line of fire escaped through a bend");
        assert!(blocked > 0. && blocked < end);
        for pair in path.windows(2) {
            let z = (pair[0].z + pair[1].z) * 0.5;
            let (x, radius, y) = section(z).expect("section");
            let from = [x, y + 1.61, z];
            // The ceiling is a flat facet between adjacent roof ridges. Sample
            // both ends before averaging, since wider openings cap at 4.83 m.
            let expected = |width: f64| if width > 1.3 + 0.62 / 0.34 { 4.83 } else { 4.21 + (width - 1.3) * 0.34 };
            let roof = (expected(pair[0].radius) + expected(pair[1].radius)) * 0.5;
            for (direction, distance) in
                [([1., 0., 0.], radius), ([-1., 0., 0.], radius), ([0., -1., 0.], 1.61), ([0., 1., 0.], roof - 1.61)]
            {
                // The treatment rig and isolation tank intercept lateral shots before
                // they reach the outer shell. Test the first actual solid in that row.
                let mut distance = distance;
                for wall in mission::maze::WALLS {
                    if direction[0] != 0. && (wall.z - z).abs() <= wall.depth / 2. && wall.high > from[1] {
                        let gap = (wall.x - x) * direction[0] - wall.w / 2.;
                        if gap > 0. && gap < distance {
                            distance = gap;
                        }
                    }
                }
                assert!(rig.run.wall_hit(from, direction, distance - 0.01).is_none());
                let hit = rig.run.wall_hit(from, direction, distance + 0.01).expect("hull should stop a ray");
                assert!((hit - distance).abs() < 1e-6, "incorrect hit {hit} at {z}");
            }
        }
    }
}

#[test]
fn dropped_frags_follow_a_sloping_passage_and_ricochet_off_diagonal_walls() {
    let mut rig = lane(1);
    rig.command(Command::Frag);
    rig.ticks(42, IDLE);
    let mut initial = rig.run.frag.clone().expect("released frag");
    // Both slopes, plus a bank shot. Start each near the contact plane with a known incoming vector.
    for (z, downhill) in [(263., 1.), (220., -1.)] {
        let (x, _, y) = section(z).expect("slope");
        let mut drop = initial.clone();
        (drop.x, drop.y, drop.z) = (x, y + 0.09, z);
        (drop.vx, drop.vy, drop.vz) = (0., -4., 0.);
        rig.run.frag = Some(drop);
        for _ in 0..16 {
            rig.tick(IDLE);
            let flying = rig.run.frag.as_ref().expect("bouncing");
            let (_, _, height) = section(flying.z).expect("slope");
            assert!(flying.y >= height + 0.08 - 1e-8 && flying.vz * downhill > 0.);
        }
    }
    let (x, radius, y) = section(270.).expect("turn");
    (initial.x, initial.y, initial.z) = (x + radius - 0.1, y + 1., 270.);
    (initial.vx, initial.vy, initial.vz) = (5., 0., 0.);
    rig.run.frag = Some(initial);
    rig.tick(IDLE);
    let flying = rig.run.frag.as_ref().expect("ricochet");
    let (middle, width, _) = section(flying.z).expect("turn");
    assert!(flying.x < middle + width - 0.07 && flying.vz < -1.);
}

#[test]
fn a_falling_hoist_occupies_one_lane_once_and_leaves_both_sides_clear() {
    let mut rig = lane(3);
    rig.run.player.z = 21.28;
    rig.run.player.x = -13.6;
    assert_eq!(rig.run.wall_at(-11.65, 9., 0.3), 0.);
    rig.until(1., Held { z: 1., ..IDLE }, |run| run.player.z < 20.);
    let fell = rig.run.fall_at.expect("release at the cracked rib");
    assert_eq!(rig.log.count("bwSlam"), 0);
    rig.ticks(ticks(0.78), IDLE);
    assert_eq!(rig.log.count("bwSlam"), 1);
    assert_eq!(rig.run.wall_at(-11.65, 9., 0.3), 7.42);
    assert_eq!(rig.run.wall_at(-9., 9., 0.3), 0.);
    assert_eq!(rig.run.wall_at(-15., 9., 0.3), 0.);
    rig.until(1., Held { z: -1., ..IDLE }, |run| run.player.z > 21.1);
    rig.until(1., Held { z: 1., ..IDLE }, |run| run.player.z < 20.);
    assert_eq!(rig.run.fall_at, Some(fell));
    assert_eq!(rig.log.count("bwSlam"), 1);
    rig.start(Step::Survivors);
    assert_eq!(rig.run.fall_at, None);
    assert_eq!(rig.run.wall_at(-11.65, 9., 0.3), 0.);
}
