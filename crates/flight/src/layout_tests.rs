use super::*;
use crate::agreement::run;
use crate::frame::normalised;

/// A world well into the scripted flight, with missiles in flight at their lock, then turned and given a bolt in
/// flight at its lock and a drone down.
fn busy() -> World {
    let run = run();
    let busy = run.iter().find(|world| world.missiles.iter().any(|missile| missile.life > 0 && missile.lock.is_some()));
    let mut busy = *busy.expect("a busy world");
    busy.bolts[3] = crate::Bolt { place: [1.0, 2.0, 3.0], velocity: [0.5, 240.0, -1.0], life: 9, lock: Some(4) };
    busy.targets[1] = crate::Target { hp: 0.0, wait: 17, ..busy.targets[1] };
    busy.craft.turn = normalised([0.9, 0.1, -0.3, 0.2]);
    (busy.craft.rates, busy.craft.overheated, busy.craft.next_gun) = ([0.5, -1.0, 2.0], true, Gun::Right);
    (busy.craft.aim, busy.craft.aim_ticks, busy.craft.lock) = (Some(2), 7, Some(5));
    busy
}

/// `world` read back from its numbers, with what it shows set as it is written.
fn read_back(world: &World) -> Option<World> {
    let read = World::from_floats(&world.to_floats())?;
    let craft = Craft { thrust: world.craft.thrust, jets: world.craft.jets, beam: world.craft.beam, ..read.craft };
    Some(World { craft, hits: world.hits, ..read })
}

#[test]
fn a_world_and_controls_come_back_from_their_numbers_as_they_went() {
    for world in [start(), busy()] {
        assert_eq!(read_back(&world), Some(world));
    }
    let controls = Controls {
        forward: -0.5,
        strafe: 1.0,
        lift: 0.25,
        yaw: -1.0,
        pitch: 0.75,
        roll: 0.0,
        boost: true,
        gear: false,
        blaster: true,
        missile: false,
        phaser: true,
    };
    assert_eq!(Controls::from_floats(&controls.to_floats()), controls);
}

#[test]
fn what_a_world_shows_is_written_and_never_read_back() {
    let world = busy();
    let mut floats = world.to_floats();
    assert_eq!(floats[CRAFT_SPEED], world.craft.speed());
    for at in [CRAFT_THRUST, CRAFT_JETS, CRAFT_BEAM, CRAFT_SPEED] {
        floats[at] = f64::NAN;
    }
    for slot in 0..HITS {
        floats[HITS_AT + slot * HIT_FLOATS + HIT_KIND] = f64::NAN;
    }
    let read = World::from_floats(&floats).expect("a world");
    assert_eq!((read.craft.thrust, read.craft.jets, read.craft.beam), (Thrust::None, 0, 0.0));
    assert!(read.hits.iter().all(|hit| hit.kind == HitKind::None));
}

#[test]
fn a_world_not_finite_or_with_a_turn_off_unit_length_or_a_count_it_cannot_hold_is_refused() {
    let floats = busy().to_floats();
    let bolt = BOLTS_AT + BOLT_FLOATS;
    let missile = MISSILES_AT + MISSILE_FLOATS;
    let target = TARGETS_AT + TARGET_FLOATS;
    for (at, number) in [
        (CRAFT_X, f64::NAN),
        (CRAFT_VZ, f64::INFINITY),
        (CRAFT_QW, f64::NAN),
        (CRAFT_QW, 2.0),
        (CRAFT_QX, 0.5),
        (CRAFT_YAW_RATE, f64::NEG_INFINITY),
        (CRAFT_GEAR, 1.5),
        (CRAFT_DOORS, -0.1),
        (CRAFT_HEAT, f64::NAN),
        (CRAFT_AIM, 6.0),
        (CRAFT_AIM_TICKS, 0.5),
        (CRAFT_AIM_TICKS, f64::from(u32::MAX)),
        (CRAFT_LOCK, -2.0),
        (CRAFT_LOCK, f64::NAN),
        (CRAFT_GUN_WAIT, -1.0),
        (CRAFT_NEXT_GUN, 2.0),
        (CRAFT_MISSILE_WAIT, 0.5),
        (CRAFT_RELOAD, 4_294_967_296.0),
        (CRAFT_RACK, 5.0),
        (bolt + BOLT_VY, f64::NAN),
        (bolt + BOLT_LIFE, 1.5),
        (bolt + BOLT_LOCK, 6.0),
        (missile + MISSILE_Z, f64::INFINITY),
        (missile + MISSILE_LOCK, 6.0),
        (missile + MISSILE_LOCK, -2.0),
        (missile + MISSILE_LIFE, f64::NAN),
        (target + TARGET_Y, f64::NAN),
        (target + TARGET_HP, 10.5),
        (target + TARGET_HP, -1.0),
        (target + TARGET_WAIT, -3.0),
    ] {
        let mut broken = floats;
        broken[at] = number;
        assert_eq!(World::from_floats(&broken), None, "{at}: {number}");
    }
    let mut stretched = floats;
    stretched[CRAFT_QW] *= 1.0 + 2.0 * UNIT_TOLERANCE;
    assert_eq!(World::from_floats(&stretched), None, "a turn stretched past rounding's drift");
    let mut drifted = floats;
    drifted[CRAFT_QW] *= 1.0 + UNIT_TOLERANCE / 4.0;
    assert!(World::from_floats(&drifted).is_some(), "a turn within rounding's drift");
}

#[test]
fn a_flag_is_held_over_a_half_and_let_go_at_it_or_as_no_number() {
    for (number, held) in [(1.0, true), (0.500_000_000_000_000_1, true), (0.5, false), (0.0, false), (f64::NAN, false)]
    {
        let mut floats = Controls::default().to_floats();
        floats[CONTROLS_PHASER] = number;
        assert_eq!(Controls::from_floats(&floats).phaser, held, "{number}");
        let mut world = start().to_floats();
        world[CRAFT_OVERHEATED] = number;
        assert_eq!(World::from_floats(&world).map(|world| world.craft.overheated), Some(held), "{number}");
    }
}

#[test]
fn every_number_is_exported_once_by_its_own_name_and_each_part_fills_its_count() {
    let names: Vec<&str> = EXPORTED.iter().map(|(name, _)| *name).collect();
    let mut unique = names.clone();
    unique.sort_unstable();
    unique.dedup();
    assert_eq!(unique.len(), names.len());
    for (prefix, floats) in [
        ("CRAFT_", CRAFT_FLOATS),
        ("BOLT_", BOLT_FLOATS),
        ("MISSILE_", MISSILE_FLOATS),
        ("TARGET_", TARGET_FLOATS),
        ("HIT_", HIT_FLOATS),
        ("CONTROLS_", CONTROLS_FLOATS),
    ] {
        let mut indices: Vec<usize> = EXPORTED
            .iter()
            .filter(|(name, _)| name.starts_with(prefix) && !name.ends_with("_FLOATS"))
            .map(|(_, at)| *at)
            .collect();
        indices.sort_unstable();
        assert_eq!(indices, (0..floats).collect::<Vec<_>>(), "{prefix}");
    }
    let parts =
        [CRAFT_FLOATS, BOLTS * BOLT_FLOATS, MISSILES * MISSILE_FLOATS, TARGETS * TARGET_FLOATS, HITS * HIT_FLOATS];
    assert_eq!(parts.iter().sum::<usize>(), WORLD_FLOATS);
    assert!(EXPORTED.contains(&("STEP_FLOATS", WORLD_FLOATS + CONTROLS_FLOATS)));
    let jets: Vec<usize> = EXPORTED.iter().filter(|(name, _)| name.starts_with("JET_")).map(|(_, bit)| *bit).collect();
    assert_eq!(jets, (0..crate::craft::JETS.len()).collect::<Vec<_>>());
    for (at, name) in crate::craft::JETS.iter().enumerate() {
        assert!(EXPORTED.contains(&(&format!("JET_{}", name.to_uppercase()), at)), "{name}");
    }
}
