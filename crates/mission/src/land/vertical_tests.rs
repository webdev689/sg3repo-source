//! Two superposed flights with a blocked side and one narrow return aisle.
use super::{Guide, Land, Point, gap, place};
use crate::armory::Loadout;
use crate::conquest::tests::{deployed, land as country, orders};
use crate::destruction::field::building::Blow;
use crate::foes::navigation::RADIUS;
use crate::land::ground::{self, Ground};
use crate::run::Run;
use crate::squad::Kits;
use crate::stage::Stage;
use crate::tables::{Gun, Kind};
use crate::tick::DT;
use crate::{Options, Profile};

pub(crate) fn tower(yaw: f64) -> Land {
    let mut solids = Vec::new();
    let mut part = |kind, x: f64, y, z: f64, size| {
        let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
        solids.push((kind, [x * cos + z * sin, y, z * cos - x * sin], size, yaw));
    };
    for y in [0., 3.2] {
        part(7, 0., y, 0., [2.4, 3.2, 5.6]);
        for side in [-1., 1.] {
            part(3, side * 1.28, y, 0., [0.16, 3.2, 5.6]);
            part(3, 1., y + 3., side * 3.8, [6., 0.2, 2.]);
        }
        part(3, 2.6, y + 3., 0., [2.8, 0.2, 5.6]);
    }
    let ground = Ground {
        west: -20,
        north: -20,
        side: 41,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 19.), (90., 19.), (180., 19.), (270., 19.)],
        solids: &solids,
    };
    let stages = [7, 7, 7, 7, 7, 7, 1, 7, 1, 7, 1, 1];
    let mut land = Land::read(&ground::built(&ground, &[(0, &stages, [12, 1, 0])])).expect("stairwell");
    land.lead(0., 12., 1.);
    land
}

#[test]
fn patrol_enters_from_the_street_rounds_a_cabinet_and_leaves_again() {
    // The only door faces south. From the landing, the back corner is hidden behind a cabinet.
    let solids = [
        (5, [0., 0., 0.], [2.4, 3.2, 5.6], 0.),
        (0, [-1.28, 0., 0.], [0.16, 3.2, 5.6], 0.),
        (0, [1.28, 0., 0.], [0.16, 3.2, 5.6], 0.),
        (0, [2., 3., -5.4], [12., 0.2, 5.2], 0.),
        (0, [2., 3., 5.4], [12., 0.2, 5.2], 0.),
        (0, [4.6, 3., 0.], [6.8, 0.2, 5.6], 0.),
        (0, [-2.6, 3., 0.], [2.8, 0.2, 5.6], 0.),
        (0, [4.2, 3.2, -3.6], [1.1, 2., 5.6], 0.),
        (0, [-4., 0., 0.], [0.2, 6.4, 16.], 0.),
        (0, [8., 0., 0.], [0.2, 6.4, 16.], 0.),
        (0, [2., 0., -8.], [12., 6.4, 0.2], 0.),
        (0, [-1.5, 0., 8.], [5., 6.4, 0.2], 0.),
        (0, [6., 0., 8.], [4., 6.4, 0.2], 0.),
    ];
    let mut land = Land::read(&ground::bytes(&Ground {
        west: -20,
        north: -20,
        side: 41,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 19.), (90., 19.), (180., 19.), (270., 19.)],
        solids: &solids,
    }))
    .expect("furnished house");
    land.lead(0., 12., 1.);
    let rear = [6.2, 3.2, -7.];
    let street = [10., 0., -4.];
    let front = [2.5, 3.2, 5.8];
    let upper = land.landing_at(rear, true).expect("upper landing");
    let lower = land.landing_at(rear, false).expect("ground landing");
    assert!(gap(place(upper), [0., -3.55]) < 0.01 && (upper[1] - rear[1]).abs() < 0.01);
    assert!(gap(place(lower), [0., 3.55]) < 0.01 && lower[1] == 0.);
    let mut guide = Guide::EMPTY;
    let mut at = street;
    let mut now = 0.;
    for goal in [rear, front, rear, street] {
        let change_floor = (at[1] - goal[1]).abs() > 1.;
        let mut door = false;
        for _ in 0..1500 {
            now += DT;
            let next = guide.patrol(&land, at, goal, RADIUS, 0.065, now).expect("patrol step");
            if !change_floor {
                assert!((next[1] - rear[1]).abs() < 0.01);
            }
            assert!((next[1] - at[1]).abs() < 0.25 && land.clear_at(next[0], next[2], next[1], RADIUS));
            door |= (next[2] - 8.).abs() < 0.1 && next[1] == 0. && (1. ..4.).contains(&next[0]);
            at = next;
            if gap(place(at), place(goal)) < 0.15 && (at[1] - goal[1]).abs() < 0.01 {
                break;
            }
        }
        assert!(gap(place(at), place(goal)) < 0.15 && (at[1] - goal[1]).abs() < 0.01, "at {at:?} heading to {goal:?}");
        assert_eq!(door, change_floor);
    }
}

#[test]
fn a_blocked_patrol_backs_off_until_its_goal_changes() {
    let mut land = Land::read(&ground::bytes(&Ground {
        west: -20,
        north: -20,
        side: 41,
        height: &|_, _| 0.,
        flags: &|x, _| u8::from(x.abs() <= 1.),
        sides: &[(0., 19.), (90., 19.), (180., 19.), (270., 19.)],
        solids: &[],
    }))
    .expect("impassable division");
    land.lead(-10., 0., 1.);
    let mut guide = Guide::EMPTY;
    let at = [-8., 0., 0.];
    let blocked = [8., 0., 0.];
    assert_eq!(guide.patrol(&land, at, blocked, RADIUS, 0.08, 1.), Some(at));
    let waiting = guide;
    assert!(waiting.waiting && waiting.until > 1.5);
    assert_eq!(guide.patrol(&land, at, blocked, RADIUS, 0.08, 1.5), Some(at));
    assert_eq!(guide, waiting);
    let turn = guide.patrol(&land, at, [-12., 0., 0.], RADIUS, 0.08, 1.5 + DT).expect("new goal");
    assert!(turn[0] < at[0]);
}

#[test]
fn repeated_rotated_flights_use_the_aisle_both_ways() {
    for yaw in [0., 0.71, -1.49] {
        let land = tower(yaw);
        let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
        let bottom = [sin * 4., 0., cos * 4.];
        let top = [2.4 * cos - sin * 3.6, 6.4, -2.4 * sin - cos * 3.6];
        assert!(gap(land.entrance(top), place(bottom)) < 0.5);
        for (mut from, to) in [(bottom, top), (top, bottom)] {
            let mut guide = Guide::EMPTY;
            let mut aisle = false;
            for tick in 0..600 {
                let next = guide.walk(&land, from, to, 0, 0.32, 0.065, f64::from(tick) * DT);
                let Some(next) = next else { break };
                assert!((next[1] - from[1]).abs() < 0.25, "jumped from {from:?} to {next:?}");
                assert!(land.clear_at(next[0], next[2], next[1], 0.32));
                aisle |= (next[1] - 3.2).abs() < 0.01 && next[0] * cos - next[2] * sin > 1.65;
                from = next;
                if gap(place(from), place(to)) < 0.6 && (from[1] - to[1]).abs() < 0.01 {
                    break;
                }
            }
            assert!(aisle && (from[1] - to[1]).abs() < 0.01, "yaw {yaw}, reached {from:?} on way to {to:?}");
        }
    }
}

#[test]
fn the_route_rounds_a_stair_cheek_even_when_a_shortcut_only_clips_its_corner() {
    let land = tower(0.);
    let here = [1.5349558813003648, 2.929697693849656];
    let turn = [0., 3.55];
    assert!(land.clear_at(here[0], here[1], 3.2, RADIUS));
    assert!(!land.level(here, turn, 3.2, RADIUS));
    let from = [here[0], 3.2, here[1]];
    let mut guide = Guide::EMPTY;
    let next = guide.walk(&land, from, [2.3, 6.4, -3.6], 0, RADIUS, 0.04, 0.).expect("detour");
    assert_ne!(next, from);
    assert!(land.clear_at(next[0], next[2], next[1], RADIUS));
}

#[test]
fn pursuers_reach_a_soldier_directly_overhead_and_follow_back_down() {
    for kind in [Kind::Husk, Kind::Skitter] {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
        run.stand_on(tower(0.));
        let index = run.spawn(kind, 2.3, -3.6, 0.);
        for target in [[2.3, 6.4, -3.6], [0., 0., 5.7]] {
            [run.player.x, run.player.motion.height, run.player.z] = target;
            run.player.y = target[1] + 1.61;
            let hp = run.player.hp;
            let mut reached = false;
            for _ in 0..2400 {
                run.t += DT;
                run.pursue(DT);
                let foe = &run.host[index];
                let from: Point = [foe.x, foe.lift, foe.z];
                if (from[1] - target[1]).abs() < 0.25 && gap(place(from), place(target)) < 1.55 {
                    reached = true;
                    break;
                }
                assert_eq!(run.player.hp, hp, "struck from {from:?}");
            }
            let foe = &run.host[index];
            assert!(reached, "{kind:?} at {:?} on way to {target:?}", [foe.x, foe.lift, foe.z]);
        }
    }
}

#[test]
fn a_cached_route_cannot_lead_onto_a_destroyed_flight() {
    let mut land = tower(0.);
    let mut guide = Guide::EMPTY;
    let from = [0., 3.2, 3.55];
    let goal = [2.3, 6.4, -3.6];
    let step = guide.walk(&land, from, goal, 0, 0.32, 0.08, 1.).expect("second flight");
    assert!(step[2] < from[2]);
    let fallen = land.field.batter([0., 4.8, 0.], Blow::of(20, 3., 4.), 1.);
    assert_eq!(fallen.len(), 1);
    assert_eq!(land.stairs().count(), 1);
    let turn = guide.walk(&land, step, goal, 0, 0.32, 0.08, 1. + DT).expect("turn back");
    assert!(turn[0] > step[0] || turn[2] > step[2], "{turn:?}");
}

#[test]
fn squadmate_follows_the_leader_across_stacked_floors() {
    let mut run = deployed(&mut country(5), &orders(7, 1, true));
    let kit = Loadout::new(Gun::Jovian, 0, 0).expect("kit");
    run.stand_on(tower(0.));
    (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (0., 4., 0., 1.61);
    run.muster(&Kits { mates: vec![kit], ..Kits::default() });
    (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (2.3, -3.6, 6.4, 8.01);
    for _ in 0..900 {
        run.t += DT;
        run.chart();
        run.tick_squad(false, DT);
        let mate = run.body(1).expect("first mate");
        if mate.motion.height > 6.3 && mate.z < -3.1 {
            break;
        }
    }
    let mate = run.body(1).expect("first mate");
    assert!(mate.motion.height > 6.3, "stopped at {:?}", [mate.x, mate.motion.height, mate.z]);
    run.stand_in(1);
    run.player.hp = 0.;
    run.stand_back();
    let field = &mut run.land.as_mut().expect("tower").field;
    assert_eq!(field.batter([0., 4.8, 0.], Blow::of(20, 3., 4.), run.t).len(), 1);
    for _ in 0..60 {
        run.t += DT;
        run.tick_squad(false, DT);
    }
    let fallen = run.body(1).expect("fallen mate");
    assert!((fallen.motion.height - 3.2).abs() < 0.01, "unsupported at {}", fallen.motion.height);
}

#[test]
fn a_nearer_stair_on_the_next_lot_does_not_steal_arrivals_or_departures() {
    for grouped in [true, false] {
        let (flight, deck) = if grouped { (7, 3) } else { (5, 0) };
        let solids = [
            (flight, [-7.5, 0., 0.], [2.4, 3.2, 5.6], 0.),
            (deck, [-4.75, 3., -3.8], [9.5, 0.2, 2.], 0.),
            (flight, [3.5, 0., 0.], [2.4, 3.2, 5.6], 0.),
            (deck, [3.5, 3., -3.8], [5., 0.2, 2.], 0.),
        ];
        let plot = Ground {
            west: -20,
            north: -20,
            side: 41,
            height: &|_, _| 0.,
            flags: &|_, _| 0,
            sides: &[(0., 19.), (90., 19.), (180., 19.), (270., 19.)],
            solids: &solids,
        };
        let houses: [ground::Building<'_>; 2] = [(0, &[7, 7], [12, 1, 0]), (2, &[7, 7], [12, 1, 0])];
        let map = ground::built(&plot, if grouped { &houses } else { &[] });
        let land = Land::read(&map).expect("two neighbouring lots");
        let first = [-0.6, 3.2, -3.55];
        let second = [2.5, 3.2, -3.55];
        assert!(gap(land.entrance(first), [-7.5, 3.55]) < 0.01);
        assert!(gap(land.entrance(second), [3.5, 3.55]) < 0.01);
        let mut guide = Guide::EMPTY;
        let mut at = first;
        let mut street = false;
        for tick in 0..800 {
            let next = guide.walk(&land, at, second, 0, 0.32, 0.07, f64::from(tick) * DT);
            let Some(next) = next else { break };
            assert!((next[1] - at[1]).abs() < 0.25);
            at = next;
            street |= at[0].abs() < 1. && at[1] == 0. && at[2] > 2.8;
            if gap(place(at), place(second)) < 0.2 && at[1] > 3.1 {
                break;
            }
        }
        assert!(street && gap(place(at), place(second)) < 0.2 && at[1] > 3.1, "grouped {grouped} at {at:?}");
    }
}

#[test]
fn a_soldier_standing_on_a_counter_is_still_reached_by_the_stairs() {
    use crate::destruction::field::Kind as Solid;
    for yaw in [0., -0.88] {
        let mut land = tower(yaw);
        let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
        let at = |x: f64, y, z: f64| [x * cos + z * sin, y, z * cos - x * sin];
        assert!(land.field.register(at(2.5, 6.9, -3.72), [1.6, 1., 1.25], yaw, Solid::Shell));
        let target = at(2.5, 7.4, -3.72);
        assert!(gap(land.entrance(target), place(at(0., 0., 3.55))) < 0.01);
        let mut guide = Guide::EMPTY;
        let mut from = at(0., 0., 4.);
        let mut aisle = false;
        let mut at_lip = false;
        for tick in 0..1000 {
            let Some(next) = guide.walk(&land, from, target, 0, RADIUS, 0.06, f64::from(tick) * DT) else {
                at_lip = true;
                break;
            };
            assert!((from[1] - next[1]).abs() < 0.25 && land.clear_at(next[0], next[2], next[1], RADIUS));
            aisle |= (next[1] - 3.2).abs() < 0.01 && next[0] * cos - next[2] * sin > 1.65;
            from = next;
        }
        assert!(at_lip && aisle && (from[1] - 6.4).abs() < 0.01 && gap(place(from), place(target)) < 1.28, "{from:?}");
        // After a pull-up, let the existing drop physics handle the first step off the counter.
        let landing = at(0., 6.4, -3.55);
        assert_eq!(guide.walk(&land, target, landing, 0, RADIUS, 0.06, 21.), None);
        assert!(guide.walk(&land, from, landing, 0, RADIUS, 0.06, 22.).is_some());

        // A surviving prop cannot keep a route to its destroyed storey alive.
        assert_eq!(land.field.batter(at(0., 4.8, 0.), Blow::of(20, 3., 4.), 23.).len(), 1);
        assert_eq!(land.entrance(target), place(target));
    }
}
