use crate::craft::Controls;
use crate::frame::{NOSE, add, cross, dot, length, less, rotated, scaled};
use crate::lock::*;
use crate::targets::*;
use crate::weapons::*;
use crate::{World, start, step};
use rules::TICK_SECONDS;

/// Nothing held, the gear wanted up.
const UP: Controls = Controls {
    forward: 0.0,
    strafe: 0.0,
    lift: 0.0,
    yaw: 0.0,
    pitch: 0.0,
    roll: 0.0,
    boost: false,
    gear: false,
    blaster: false,
    missile: false,
    phaser: false,
};

/// The start's world with only the drones in `kept` up, each moved to its place; the rest down for good.
fn with_drones(kept: &[(usize, [f64; 3])]) -> World {
    let mut world = start();
    world.craft.gear = 0.0;
    for (slot, target) in world.targets.iter_mut().enumerate() {
        *target = match kept.iter().find(|(kept, _)| *kept == slot) {
            Some((_, place)) => Target { place: *place, hp: FULL_HP, wait: 0 },
            None => Target { hp: 0.0, wait: u32::MAX, ..*target },
        };
    }
    world
}

/// The world after `ticks` ticks under `controls`, and every hit of every tick.
fn run(world: &World, controls: &Controls, ticks: u32) -> (World, Vec<Hit>) {
    let mut hits = Vec::new();
    let mut world = *world;
    for _ in 0..ticks {
        world = step(&world, controls);
        hits.extend(world.hits.iter().filter(|hit| hit.kind != HitKind::None));
    }
    (world, hits)
}

fn live_bolts(world: &World) -> Vec<Bolt> {
    world.bolts.iter().filter(|bolt| bolt.life > 0).copied().collect()
}

/// The way from `from` to `to`, of unit length.
fn way(from: [f64; 3], to: [f64; 3]) -> [f64; 3] {
    let off = less(to, from);
    scaled(off, 1.0 / length(off))
}

/// How far `point` lies off the line through `from` along the unit `way`.
fn off_line(point: [f64; 3], from: [f64; 3], way: [f64; 3]) -> f64 {
    length(cross(less(point, from), way))
}

#[test]
fn bolts_leave_the_guns_by_turns_aimed_to_meet_ahead_at_the_crafts_speed_that_way_and_more() {
    let mut world = with_drones(&[]);
    world.craft.velocity = [3.0, 20.0, -1.0];
    let blaster = Controls { blaster: true, ..UP };
    let first = step(&world, &blaster);
    let [bolt] = live_bolts(&first)[..] else { panic!("one bolt") };
    let meet = first.craft.point([0.0, CONVERGE, 0.0]);
    let left = way(bolt.place, meet);
    assert_eq!(bolt.place, add(first.craft.place, MUZZLE_LEFT));
    assert!(length(less(bolt.velocity, scaled(left, dot(first.craft.velocity, left) + BOLT_SPEED))) < 1e-9);
    assert_eq!((bolt.life, bolt.lock), (BOLT_TICKS, None));
    let (waiting, _) = run(&first, &blaster, GUN_TICKS - 1);
    assert_eq!(live_bolts(&waiting).len(), 1);
    let second = step(&waiting, &blaster);
    let right = live_bolts(&second).into_iter().find(|bolt| bolt.life == BOLT_TICKS).expect("a second bolt");
    assert_eq!(right.place, add(second.craft.place, MUZZLE_RIGHT));
    let meet = second.craft.point([0.0, CONVERGE, 0.0]);
    assert!(off_line(meet, right.place, way([0.0; 3], right.velocity)) < 1e-9, "both guns meet ahead");
    assert_eq!(live_bolts(&second).len(), 2);
}

#[test]
fn a_bolt_strikes_the_nearest_drone_in_its_way_sparks_and_is_spent() {
    let muzzle = MUZZLE_RIGHT;
    let ahead = way(muzzle, [0.0, CONVERGE, 0.0]);
    let world = with_drones(&[(0, add(muzzle, scaled(ahead, 60.0))), (1, add(muzzle, scaled(ahead, 30.0)))]);
    let mut aimed = world;
    aimed.craft.next_gun = crate::Gun::Right;
    let (struck, hits) = run(&aimed, &Controls { blaster: true, ..UP }, 1);
    assert!(hits.is_empty());
    let (struck, hits) = run(&struck, &UP, 30);
    assert_eq!(hits.len(), 1);
    assert_eq!(hits[0].kind, HitKind::Spark);
    assert!((length(less(hits[0].place, muzzle)) - (30.0 - TARGET_RADIUS)).abs() < 1e-9, "{:?}", hits[0].place);
    assert_eq!((struck.targets[1].hp, struck.targets[0].hp), (FULL_HP - BOLT_DAMAGE, FULL_HP));
    assert!(live_bolts(&struck).is_empty());
}

#[test]
fn a_locked_bolt_leaves_aimed_at_its_drone_turns_after_it_and_strikes_it() {
    let drone = [60.0, 150.0, 20.0];
    let mut world = with_drones(&[(4, drone)]);
    world.craft.lock = Some(4);
    let fired = step(&world, &Controls { blaster: true, ..UP });
    let [bolt] = live_bolts(&fired)[..] else { panic!("one bolt") };
    assert_eq!(bolt.lock, Some(4));
    assert!(length(less(way([0.0; 3], bolt.velocity), way(bolt.place, drone))) < 1e-12, "aimed at its drone");
    let mut wide = fired;
    let turned_off = rotated([libm::cos(0.15), 0.0, 0.0, libm::sin(0.15)], bolt.velocity);
    wide.bolts.iter_mut().filter(|bolt| bolt.life > 0).for_each(|bolt| bolt.velocity = turned_off);
    let next = step(&wide, &UP);
    let [turned] = live_bolts(&next)[..] else { panic!("one bolt") };
    let most = libm::cos(BOLT_TURN * TICK_SECONDS) - 1e-12;
    assert!(dot(way([0.0; 3], turned.velocity), way([0.0; 3], turned_off)) >= most, "no faster than its turn");
    assert!(
        dot(way([0.0; 3], turned.velocity), way(turned.place, drone))
            > dot(way([0.0; 3], turned_off), way(bolt.place, drone))
    );
    let (after, hits) = run(&wide, &UP, 60);
    assert!(hits.iter().any(|hit| hit.kind == HitKind::Spark), "it turns after its drone and strikes it");
    assert_eq!(after.targets[4].hp, FULL_HP - BOLT_DAMAGE);
    let mut lost = fired;
    lost.targets[4] = Target { hp: 0.0, wait: u32::MAX, ..lost.targets[4] };
    let flown = live_bolts(&step(&lost, &UP))[0];
    assert_eq!((flown.lock, flown.velocity), (None, bolt.velocity), "its drone down, it flies straight on");
}

#[test]
fn a_drone_shot_down_shows_it_waits_and_comes_back_home_whole() {
    let mut world = start();
    world.targets[2].hp = BOLT_DAMAGE;
    world.bolts[0] = Bolt { place: less(HOMES[2], [0.0, 10.0, 0.0]), velocity: [0.0, 600.0, 0.0], life: 5, lock: None };
    let downed = step(&world, &UP);
    let kinds: Vec<HitKind> = downed.hits.iter().map(|hit| hit.kind).filter(|kind| *kind != HitKind::None).collect();
    assert_eq!(kinds, [HitKind::Spark, HitKind::Down]);
    assert_eq!((downed.targets[2].hp, downed.targets[2].wait), (0.0, RESPAWN_TICKS));
    let (waiting, _) = run(&downed, &UP, RESPAWN_TICKS - 1);
    assert!(!waiting.targets[2].is_live());
    let back = step(&waiting, &UP).targets[2];
    assert_eq!(back, Target { place: HOMES[2], hp: FULL_HP, wait: 0 });
}

#[test]
fn a_missile_waits_for_its_doors_then_launches_by_turns_and_the_rack_reloads_while_let_go() {
    let missile = Controls { missile: true, ..UP };
    let (opening, _) = run(&with_drones(&[]), &missile, 20);
    assert!(opening.craft.doors < 1.0 && opening.missiles.iter().all(|missile| missile.life == 0));
    let mut world = opening;
    let mut launched = Vec::new();
    for tick in 0..200 {
        world = step(&world, &missile);
        let fresh = world.missiles.iter().filter(|missile| missile.life == MISSILE_TICKS);
        launched.extend(fresh.map(|missile| (tick, missile.place)));
    }
    let ticks: Vec<u32> = launched.iter().map(|(tick, _)| *tick).collect();
    let gaps: Vec<u32> = ticks.windows(2).map(|pair| pair[1] - pair[0]).collect();
    assert_eq!((launched.len(), gaps), (4, vec![LAUNCH_TICKS; 3]));
    let sides: Vec<bool> = launched.iter().map(|(_, place)| place[0] < world.craft.place[0]).collect();
    assert_eq!(sides, [true, false, true, false], "the tubes take turns, left first");
    assert_eq!(world.craft.rack, 0);
    assert!(world.craft.doors < 1.0, "an empty rack shuts the doors once a launch's wait is over");
    let (reloading, _) = run(&world, &UP, RELOAD_TICKS);
    assert_eq!(reloading.craft.rack, 1);
    let (full, _) = run(&world, &UP, RELOAD_TICKS * 6);
    assert_eq!(full.craft.rack, RACK);
}

#[test]
fn a_missile_flies_straight_from_its_tube_to_the_lock_and_bursts_on_it_or_straight_on_without_one() {
    let drone = [70.0, 190.0, -15.0];
    let mut world = with_drones(&[(3, drone), (4, add(drone, [0.0, 0.0, 6.0]))]);
    (world.craft.doors, world.craft.lock) = (1.0, Some(3));
    let launched = step(&world, &Controls { missile: true, ..UP });
    let missile = launched.missiles[0];
    let line = way(missile.place, drone);
    assert_eq!(missile.lock, Some(3));
    assert!(length(less(way([0.0; 3], missile.velocity), line)) < 1e-12, "launched straight at its lock");
    let mut flying = launched;
    let mut blasts = Vec::new();
    for _ in 0..240 {
        flying = step(&flying, &UP);
        blasts.extend(flying.hits.iter().filter(|hit| hit.kind == HitKind::Blast).copied());
        if flying.missiles[0].life > 0 {
            assert!(off_line(flying.missiles[0].place, missile.place, line) < 1e-9, "off the line to its lock");
        }
    }
    assert_eq!(blasts.len(), 1);
    assert!(length(less(blasts[0].place, drone)) <= PROXIMITY + 1e-9, "{:?}", blasts[0].place);
    assert_eq!((flying.targets[3].hp, flying.targets[4].hp), (FULL_HP - BLAST_DAMAGE, FULL_HP - BLAST_DAMAGE));
    world.craft.lock = None;
    let straight = step(&world, &Controls { missile: true, ..UP }).missiles[0];
    assert_eq!(straight.lock, None);
    assert!(length(less(way([0.0; 3], straight.velocity), NOSE)) < 1e-12, "with no lock, straight along the nose");
}

#[test]
fn a_missile_whose_lock_goes_down_flies_straight_on_and_bursts_where_its_life_ends() {
    let mut world = with_drones(&[]);
    world.missiles[0] = Missile { place: [0.0; 3], velocity: [0.0, 10.0, 0.0], life: 3, lock: Some(1) };
    let flown = step(&world, &UP).missiles[0];
    assert_eq!((flown.lock, flown.velocity[0], flown.velocity[2]), (None, 0.0, 0.0));
    assert_eq!(flown.velocity[1], 10.0 + MISSILE_ACCEL * TICK_SECONDS);
    let (spent, hits) = run(&world, &UP, 3);
    assert!(spent.missiles[0].life == 0 && hits.iter().any(|hit| hit.kind == HitKind::Blast));
}

#[test]
fn the_phaser_stops_at_the_first_drone_burns_it_overheats_and_rests_until_cool() {
    let world = with_drones(&[(0, [0.0, 80.0, 0.0]), (1, [0.0, 140.0, 0.0])]);
    let phaser = Controls { phaser: true, ..UP };
    let first = step(&world, &phaser);
    let from = first.craft.point(LENS);
    let near = libm::sqrt(TARGET_RADIUS * TARGET_RADIUS - from[2] * from[2]);
    assert!((first.craft.beam - (80.0 - near - from[1])).abs() < 1e-9, "{}", first.craft.beam);
    let (burning, hits) = run(&world, &phaser, 59);
    let burns = hits.iter().filter(|hit| hit.kind == HitKind::Burn).count();
    assert_eq!(burns, 10, "a burn shown each tenth of a second");
    assert!(!burning.craft.overheated && burning.targets[1].hp == FULL_HP);
    assert!((burning.targets[0].hp - (FULL_HP - PHASER_DAMAGE * 59.0 * TICK_SECONDS)).abs() < 1e-9);
    let (downed, _) = run(&burning, &phaser, 2);
    assert!(!downed.targets[0].is_live(), "a second of the beam takes a drone down");
    let mut overheated = downed;
    let mut ticks = 61;
    while !overheated.craft.overheated {
        (overheated, ticks) = (step(&overheated, &phaser), ticks + 1);
    }
    assert!((120..=121).contains(&ticks), "about two seconds' firing: {ticks}");
    assert!(overheated.craft.heat == 1.0 && overheated.craft.beam > 0.0, "the beam shows on the tick it overheats");
    assert_eq!(step(&overheated, &phaser).craft.beam, 0.0, "overheated, it does not fire");
    let cooling = (1.0 - COOLED_AT) / (COOL * TICK_SECONDS);
    let (mut cool, mut ticks) = (overheated, 0_u32);
    while cool.craft.overheated {
        (cool, ticks) = (step(&cool, &phaser), ticks + 1);
    }
    assert!((f64::from(ticks) - cooling).abs() <= 1.0, "it cools as long while held: {ticks} for {cooling}");
    assert!(cool.craft.heat <= COOLED_AT && cool.craft.beam == 0.0);
    assert!(step(&cool, &phaser).craft.beam > 0.0, "cooled, it fires again");
}

#[test]
fn a_new_bolt_takes_the_first_free_slot_else_the_one_with_least_life_left() {
    let mut world = with_drones(&[]);
    world.bolts[0] = Bolt { place: [0.0, -900.0, 0.0], velocity: [0.0; 3], life: 50, lock: None };
    let fired = step(&world, &Controls { blaster: true, ..UP });
    assert_eq!((fired.bolts[0].life, fired.bolts[1].life), (49, BOLT_TICKS));
    for (slot, bolt) in world.bolts.iter_mut().enumerate() {
        let life = [40, 30, 30, 50][slot % 4];
        *bolt = Bolt { place: [0.0, -900.0, 0.0], velocity: [0.0; 3], life, lock: None };
    }
    let fired = step(&world, &Controls { blaster: true, ..UP });
    let fresh: Vec<usize> = (0..BOLTS).filter(|slot| fired.bolts[*slot].life == BOLT_TICKS).collect();
    assert_eq!(fresh, [1]);
    assert_eq!(fired, step(&world, &Controls { blaster: true, ..UP }), "the same every time");
}

#[test]
fn a_tick_keeps_at_most_its_hit_slots_and_drops_the_rest() {
    let mut world = with_drones(&[(0, [0.0, 50.0, 0.0])]);
    world.targets[0].hp = BOLT_DAMAGE * 10.0;
    for (slot, bolt) in world.bolts.iter_mut().take(12).enumerate() {
        let offset = scaled([1.0, 0.0, 0.0], (slot % 5) as f64 * 0.1);
        *bolt = Bolt { place: add([0.0, 45.0, 0.0], offset), velocity: [0.0, 190.0, 0.0], life: 10, lock: None };
    }
    let struck = step(&world, &UP);
    assert!(struck.hits.iter().all(|hit| hit.kind == HitKind::Spark), "eight of ten sparks; the down dropped");
    assert_eq!((struck.targets[0].hp, struck.targets[0].wait), (0.0, RESPAWN_TICKS));
    assert_eq!(live_bolts(&struck).len(), 2, "the two after it went down fly on");
}

/// The world with only the drones `kept` up, the craft aimed at none and locked onto `lock`, stepped `ticks` times.
fn aimed(kept: &[(usize, [f64; 3])], lock: Option<usize>, ticks: u32) -> World {
    let mut world = with_drones(kept);
    world.craft.lock = lock;
    run(&world, &UP, ticks).0
}

/// A place `far` ahead of the start, `degrees` off the nose to the right.
fn off_nose(far: f64, degrees: f64) -> [f64; 3] {
    let angle = degrees.to_radians();
    [far * libm::sin(angle), far * libm::cos(angle), 0.0]
}

#[test]
fn a_drone_held_near_the_nose_is_locked_after_its_ticks_and_the_lock_holds_near_the_nose_then_lets_go() {
    let ahead = [(2, off_nose(150.0, 2.0))];
    let aiming = aimed(&ahead, None, LOCK_TICKS - 1).craft;
    assert_eq!((aiming.aim, aiming.aim_ticks, aiming.lock), (Some(2), LOCK_TICKS - 1, None));
    let locked = aimed(&ahead, None, LOCK_TICKS).craft;
    assert_eq!((locked.aim, locked.lock), (Some(2), Some(2)));
    assert_eq!(aimed(&ahead, None, LOCK_TICKS * 3).craft.aim_ticks, LOCK_TICKS, "the count stops at the lock");
    assert_eq!(aimed(&[(2, off_nose(150.0, 8.0))], None, LOCK_TICKS * 2).craft.lock, None, "too wide to aim at");
    assert_eq!(aimed(&[(2, off_nose(LOCK_RANGE + 1.0, 0.0))], None, LOCK_TICKS).craft.lock, None, "too far");
    let kept = aimed(&[(2, off_nose(150.0, 25.0))], Some(2), 1).craft;
    assert_eq!((kept.aim, kept.lock), (None, Some(2)), "a lock holds near the nose");
    assert_eq!(aimed(&[(2, off_nose(150.0, 35.0))], Some(2), 1).craft.lock, None, "and lets go past it");
    assert_eq!(aimed(&[(2, off_nose(LOCK_RANGE + 1.0, 20.0))], Some(2), 1).craft.lock, None, "and out of reach");
    assert_eq!(aimed(&[(2, off_nose(150.0, 180.0))], Some(2), 1).craft.lock, None, "and behind");
    assert_eq!(aimed(&[], Some(2), 1).craft.lock, None, "and once its drone is down");
}

#[test]
fn the_drone_nearest_the_nose_is_aimed_at_and_the_lock_passes_to_it() {
    let both = [(1, off_nose(100.0, 4.0)), (3, off_nose(300.0, -1.0))];
    assert_eq!(aimed(&both, None, 1).craft.aim, Some(3), "nearest the nose's line, not the nearest drone");
    let tied = [(1, off_nose(200.0, 3.0)), (3, off_nose(200.0, -3.0))];
    assert_eq!(aimed(&tied, None, 1).craft.aim, Some(1), "the lower slot of two as near");
    let passing = [(1, off_nose(150.0, 20.0)), (3, off_nose(200.0, 1.0))];
    assert_eq!(aimed(&passing, Some(1), LOCK_TICKS - 1).craft.lock, Some(1), "held till the other's count is up");
    assert_eq!(aimed(&passing, Some(1), LOCK_TICKS).craft.lock, Some(3));
}
