use crate::craft::Controls;
use crate::frame::{add, length, less, scaled};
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

#[test]
fn bolts_leave_the_guns_by_turns_with_the_crafts_velocity_and_more_along_the_nose() {
    let mut world = with_drones(&[]);
    world.craft.velocity = [3.0, 20.0, -1.0];
    let blaster = Controls { blaster: true, ..UP };
    let first = step(&world, &blaster);
    let [bolt] = live_bolts(&first)[..] else { panic!("one bolt") };
    assert_eq!(bolt.velocity, add(first.craft.velocity, [0.0, BOLT_SPEED, 0.0]));
    assert_eq!(bolt.place, add(first.craft.place, MUZZLE_LEFT));
    assert_eq!(bolt.life, BOLT_TICKS);
    let (waiting, _) = run(&first, &blaster, GUN_TICKS - 1);
    assert_eq!(live_bolts(&waiting).len(), 1);
    let second = step(&waiting, &blaster);
    let right = live_bolts(&second).into_iter().find(|bolt| bolt.life == BOLT_TICKS).expect("a second bolt");
    assert_eq!(right.place, add(second.craft.place, MUZZLE_RIGHT));
    assert_eq!(live_bolts(&second).len(), 2);
}

#[test]
fn a_bolt_strikes_the_nearest_drone_in_its_way_sparks_and_is_spent() {
    let world = with_drones(&[(0, [3.45, 60.0, 0.35]), (1, [3.45, 30.0, 0.35])]);
    let mut aimed = world;
    aimed.craft.next_gun = crate::Gun::Right;
    let (struck, hits) = run(&aimed, &Controls { blaster: true, ..UP }, 1);
    assert!(hits.is_empty());
    let (struck, hits) = run(&struck, &UP, 30);
    assert_eq!(hits.len(), 1);
    assert_eq!((hits[0].kind, hits[0].place[1]), (HitKind::Spark, 30.0 - TARGET_RADIUS));
    assert_eq!((struck.targets[1].hp, struck.targets[0].hp), (FULL_HP - BOLT_DAMAGE, FULL_HP));
    assert!(live_bolts(&struck).is_empty());
}

#[test]
fn a_drone_shot_down_shows_it_waits_and_comes_back_home_whole() {
    let mut world = start();
    world.targets[2].hp = BOLT_DAMAGE;
    world.bolts[0] = Bolt { place: less(HOMES[2], [0.0, 10.0, 0.0]), velocity: [0.0, 600.0, 0.0], life: 5 };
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
fn a_missile_locks_only_onto_a_drone_within_its_reach_and_cone_and_bursts_on_it() {
    let launch = |place: [f64; 3]| {
        let mut world = with_drones(&[(3, place)]);
        world.craft.doors = 1.0;
        step(&world, &Controls { missile: true, ..UP }).missiles[0].lock
    };
    let wide = |degrees: f64| {
        let angle = degrees.to_radians();
        [libm::sin(angle) * 200.0, libm::cos(angle) * 200.0, 0.0]
    };
    assert_eq!(launch(wide(24.0)), Some(3));
    assert_eq!(launch(wide(26.0)), None);
    assert_eq!(launch([0.0, LOCK_RANGE + 1.0, 0.0]), None);
    let locked_from = |drones: &[(usize, [f64; 3])]| {
        let mut world = with_drones(drones);
        world.craft.doors = 1.0;
        step(&world, &Controls { missile: true, ..UP })
    };
    let nearest = locked_from(&[(3, wide(20.0)), (5, [0.0, 150.0, 0.0])]).missiles[0].lock;
    assert_eq!(nearest, Some(5), "the nearest in the cone, not the first slot");
    assert_eq!(locked_from(&[(3, wide(20.0)), (4, wide(-20.0))]).missiles[0].lock, Some(3), "the lower of two as near");
    let launched = locked_from(&[(3, wide(20.0)), (4, add(wide(20.0), [0.0, 0.0, 6.0]))]);
    assert_eq!(launched.missiles[0].lock, Some(3));
    let (burst, hits) = run(&launched, &UP, 240);
    let blasts: Vec<&Hit> = hits.iter().filter(|hit| hit.kind == HitKind::Blast).collect();
    assert_eq!(blasts.len(), 1);
    assert!(length(less(blasts[0].place, wide(20.0))) <= PROXIMITY + 1e-9, "{:?}", blasts[0].place);
    assert_eq!((burst.targets[3].hp, burst.targets[4].hp), (FULL_HP - BLAST_DAMAGE, FULL_HP - BLAST_DAMAGE));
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
fn the_phaser_stops_at_the_first_drone_burns_it_overheats_and_locks_until_cool() {
    let world = with_drones(&[(0, [0.0, 80.0, 0.0]), (1, [0.0, 140.0, 0.0])]);
    let phaser = Controls { phaser: true, ..UP };
    let first = step(&world, &phaser);
    let from = first.craft.point(LENS);
    let near = libm::sqrt(TARGET_RADIUS * TARGET_RADIUS - from[2] * from[2]);
    assert!((first.craft.beam - (80.0 - near - from[1])).abs() < 1e-9, "{}", first.craft.beam);
    let (burning, hits) = run(&world, &phaser, 119);
    let burns = hits.iter().filter(|hit| hit.kind == HitKind::Burn).count();
    assert_eq!(burns, 20, "a burn shown each tenth of a second");
    assert!(!burning.craft.locked && burning.targets[1].hp == FULL_HP);
    assert!((burning.targets[0].hp - (FULL_HP - PHASER_DAMAGE * 119.0 * TICK_SECONDS)).abs() < 1e-9);
    let mut locked = burning;
    let mut ticks = 119;
    while !locked.craft.locked {
        (locked, ticks) = (step(&locked, &phaser), ticks + 1);
    }
    assert!((120..=121).contains(&ticks), "about two seconds' firing: {ticks}");
    assert!(locked.craft.heat == 1.0 && locked.craft.beam > 0.0, "the beam shows on the tick it locks");
    assert_eq!(step(&locked, &phaser).craft.beam, 0.0, "locked, it does not fire");
    let cooling = (1.0 - UNLOCK_AT) / (COOL * TICK_SECONDS);
    let (mut cool, mut ticks) = (locked, 0_u32);
    while cool.craft.locked {
        (cool, ticks) = (step(&cool, &phaser), ticks + 1);
    }
    assert!((f64::from(ticks) - cooling).abs() <= 1.0, "it cools as long while held: {ticks} for {cooling}");
    assert!(cool.craft.heat <= UNLOCK_AT && cool.craft.beam == 0.0);
    assert!(step(&cool, &phaser).craft.beam > 0.0, "unlocked, it fires again");
}

#[test]
fn a_new_bolt_takes_the_first_free_slot_else_the_one_with_least_life_left() {
    let mut world = with_drones(&[]);
    world.bolts[0] = Bolt { place: [0.0, -900.0, 0.0], velocity: [0.0; 3], life: 50 };
    let fired = step(&world, &Controls { blaster: true, ..UP });
    assert_eq!((fired.bolts[0].life, fired.bolts[1].life), (49, BOLT_TICKS));
    for (slot, bolt) in world.bolts.iter_mut().enumerate() {
        let life = [40, 30, 30, 50][slot % 4];
        *bolt = Bolt { place: [0.0, -900.0, 0.0], velocity: [0.0; 3], life };
    }
    let fired = step(&world, &Controls { blaster: true, ..UP });
    let fresh: Vec<usize> = (0..BOLTS).filter(|slot| fired.bolts[*slot].life == BOLT_TICKS).collect();
    assert_eq!(fresh, [1]);
    assert_eq!(fired, step(&world, &Controls { blaster: true, ..UP }), "the same every time");
}

#[test]
fn a_tick_keeps_at_most_its_hit_slots_and_drops_the_rest() {
    let mut world = with_drones(&[(0, [0.0, 50.0, 0.0])]);
    for (slot, bolt) in world.bolts.iter_mut().take(12).enumerate() {
        let offset = scaled([1.0, 0.0, 0.0], (slot % 5) as f64 * 0.1);
        *bolt = Bolt { place: add([0.0, 45.0, 0.0], offset), velocity: [0.0, 190.0, 0.0], life: 10 };
    }
    let struck = step(&world, &UP);
    assert!(struck.hits.iter().all(|hit| hit.kind == HitKind::Spark), "eight of ten sparks; the down dropped");
    assert_eq!((struck.targets[0].hp, struck.targets[0].wait), (0.0, RESPAWN_TICKS));
    assert_eq!(live_bolts(&struck).len(), 2, "the two after it went down fly on");
}
