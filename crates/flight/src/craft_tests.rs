use crate::craft::*;
use crate::frame::{NOSE, length_squared, rotated};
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

/// The start's world with the gear up and the craft at `velocity`.
fn flying(velocity: [f64; 3]) -> World {
    let mut world = start();
    (world.craft.gear, world.craft.velocity) = (0.0, velocity);
    world
}

/// The world after `ticks` ticks under `controls`.
fn after(world: &World, controls: &Controls, ticks: u32) -> World {
    (0..ticks).fold(*world, |world, _| step(&world, controls))
}

#[test]
fn the_assist_damps_the_drift_on_each_axis_let_go_and_leaves_a_held_one_alone() {
    let drifting = flying([30.0, 20.0, -10.0]);
    let second = after(&drifting, &UP, 60).craft.velocity;
    let damped = |from: f64, rate: f64| from * libm::exp(-rate * TICK_SECONDS * 60.0);
    for (axis, (from, rate)) in [(30.0, ASSIST), (20.0, DRAG), (-10.0, ASSIST)].into_iter().enumerate() {
        assert!((second[axis] - damped(from, rate)).abs() < 1e-9, "axis {axis}: {second:?}");
    }
    let strafing = after(&flying([0.0; 3]), &Controls { strafe: 1.0, ..UP }, 30).craft.velocity;
    assert!((strafing[0] - STRAFE * 0.5).abs() < 1e-9, "a held strafe is never damped: {strafing:?}");
    let lifting = after(&flying([0.0; 3]), &Controls { lift: -1.0, ..UP }, 30).craft.velocity;
    assert!((lifting[2] + LIFT * 0.5).abs() < 1e-9, "{lifting:?}");
    let pushed = after(&flying([0.0; 3]), &Controls { forward: 0.5, ..UP }, 30).craft.velocity;
    assert!((pushed[1] - LOW * 0.25).abs() < 1e-9, "the engines push by the stick: {pushed:?}");
}

#[test]
fn thrust_never_passes_a_cap_and_speed_over_one_bleeds_softly() {
    let cruising = after(&flying([0.0; 3]), &Controls { forward: 1.0, ..UP }, 600).craft;
    assert_eq!(cruising.speed(), CRUISE);
    assert_eq!(cruising.thrust, Thrust::Low);
    let boosted = after(&flying([0.0; 3]), &Controls { forward: 1.0, boost: true, ..UP }, 600).craft;
    assert_eq!((boosted.speed(), boosted.thrust), (BOOST, Thrust::High));
    let let_go = step(&flying([0.0, BOOST, 0.0]), &Controls { forward: 1.0, ..UP }).craft.speed();
    let bled = CRUISE + (BOOST - CRUISE) * libm::exp(-BLEED * TICK_SECONDS);
    assert_eq!(let_go, bled, "a tick's bleed, not a snap to the cap");
    let later = after(&flying([0.0, BOOST, 0.0]), &Controls { forward: 1.0, ..UP }, 180).craft.speed();
    assert!(later > CRUISE && later < CRUISE + 0.2, "{later}");
    let boost_without_engines = after(&flying([0.0, 60.0, 0.0]), &Controls { boost: true, ..UP }, 1).craft.speed();
    assert!(boost_without_engines < 60.0, "a boost with the engines off caps at a cruise");
}

#[test]
fn the_gear_down_slows_every_turn_and_caps_the_speed_low() {
    let full = Controls { yaw: 1.0, pitch: 1.0, roll: 1.0, ..UP };
    let free = after(&flying([0.0; 3]), &full, 60).craft.rates;
    assert_eq!(free, [PITCH_RATE, ROLL_RATE, YAW_RATE]);
    let mut geared = start();
    geared.craft.gear = 1.0;
    let slow = after(&geared, &Controls { gear: true, ..full }, 60).craft.rates;
    assert_eq!(slow, [PITCH_RATE * GEAR_TURN, ROLL_RATE * GEAR_TURN, YAW_RATE * GEAR_TURN]);
    let landing = after(&flying([0.0, CRUISE, 0.0]), &Controls { forward: 1.0, gear: true, ..UP }, 600).craft;
    assert_eq!(landing.gear, 1.0);
    assert!(landing.speed() > GEAR_CAP && landing.speed() < GEAR_CAP + 1e-5, "{}", landing.speed());
    let gear_up = after(&World { craft: landing, ..start() }, &Controls { forward: 1.0, ..UP }, 600).craft;
    assert_eq!((gear_up.gear, gear_up.speed()), (0.0, CRUISE));
}

#[test]
fn the_gear_takes_its_time_down_and_up() {
    let ticks = libm::ceil(GEAR_SECONDS / TICK_SECONDS) as u32;
    let lifting = after(&start(), &UP, ticks - 1).craft.gear;
    assert!(lifting > 0.0 && lifting < 0.02, "{lifting}");
    assert!(after(&start(), &UP, ticks).craft.gear < 1e-12);
    assert_eq!(after(&start(), &UP, ticks + 1).craft.gear, 0.0);
}

#[test]
fn each_rate_eases_toward_its_stick_and_back() {
    let most = ANGULAR_ACCEL * TICK_SECONDS;
    let mut world = flying([0.0; 3]);
    let mut yaw_rates = Vec::new();
    for _ in 0..20 {
        world = step(&world, &Controls { yaw: 1.0, ..UP });
        yaw_rates.push(world.craft.rates[2]);
    }
    let first = yaw_rates.first().copied().unwrap_or_default();
    assert_eq!(first, most);
    assert!(yaw_rates.windows(2).all(|pair| pair[1] - pair[0] <= most + 1e-15));
    assert_eq!(yaw_rates.last().copied(), Some(YAW_RATE));
    let half = after(&world, &Controls { yaw: 0.5, ..UP }, 30).craft.rates[2];
    assert!((half - YAW_RATE / 2.0).abs() < 1e-12, "{half}");
    let still = after(&world, &UP, 30).craft.rates[2];
    assert_eq!(still, 0.0);
}

#[test]
fn each_stick_turns_the_craft_its_own_way() {
    let nose_after = |controls: Controls| {
        let craft = after(&flying([0.0; 3]), &controls, 20).craft;
        (rotated(craft.turn, NOSE), rotated(craft.turn, [1.0, 0.0, 0.0]))
    };
    let (right, _) = nose_after(Controls { yaw: 1.0, ..UP });
    assert!(right[0] > 0.1 && right[2].abs() < 1e-12, "yaw right takes the nose east: {right:?}");
    let (up, _) = nose_after(Controls { pitch: 1.0, ..UP });
    assert!(up[2] > 0.1 && up[0].abs() < 1e-12, "pitch up takes the nose up: {up:?}");
    let (ahead, wing) = nose_after(Controls { roll: 1.0, ..UP });
    assert!(wing[2] < -0.1 && ahead == NOSE, "roll right takes the right wing down: {wing:?}");
}

#[test]
fn the_engines_push_along_the_nose_wherever_it_points() {
    let turned = after(&flying([0.0; 3]), &Controls { yaw: 0.7, pitch: -0.4, roll: 0.9, ..UP }, 50);
    let settled = after(&turned, &UP, 30);
    let nose = rotated(settled.craft.turn, NOSE);
    assert!(nose[1] < 0.5 && nose[0] > 0.1, "turned well away from north: {nose:?}");
    let pushed = after(
        &World { craft: Craft { velocity: [0.0; 3], ..settled.craft }, ..settled },
        &Controls { forward: 1.0, ..UP },
        30,
    );
    for (axis, speed) in pushed.craft.velocity.into_iter().enumerate() {
        assert!((speed - nose[axis] * LOW * 0.5).abs() < 1e-9, "{:?} along {nose:?}", pushed.craft.velocity);
    }
}

#[test]
fn the_turn_stays_unit_length_over_a_long_flight_of_every_stick() {
    let mut world = flying([0.0; 3]);
    for tick in 0..100_000_u32 {
        let wave = |period: u32| if (tick / period).is_multiple_of(2) { 1.0 } else { -0.7 };
        let controls = Controls { yaw: wave(37), pitch: wave(53), roll: wave(71), forward: wave(97), ..UP };
        world = step(&world, &controls);
    }
    assert!((length_squared(world.craft.turn) - 1.0).abs() < 1e-12, "{:?}", world.craft.turn);
}

#[test]
fn each_push_and_turn_fires_its_own_jets() {
    let bit = |jets: &[u32]| jets.iter().fold(0, |bits, jet| bits | 1 << jet);
    for (controls, jets) in [
        (Controls { strafe: 1.0, ..UP }, bit(&[JET_NOSE_LEFT, JET_TAIL_LEFT])),
        (Controls { strafe: -1.0, ..UP }, bit(&[JET_NOSE_RIGHT, JET_TAIL_RIGHT])),
        (Controls { lift: 1.0, ..UP }, bit(&[JET_NOSE_DOWN, JET_TAIL_LEFT_DOWN, JET_TAIL_RIGHT_DOWN])),
        (Controls { lift: -1.0, ..UP }, bit(&[JET_NOSE_UP, JET_TAIL_LEFT_UP, JET_TAIL_RIGHT_UP])),
        (Controls { forward: -1.0, ..UP }, bit(&[JET_NOSE_FRONT_LEFT, JET_NOSE_FRONT_RIGHT])),
        (Controls { yaw: 1.0, ..UP }, bit(&[JET_NOSE_LEFT, JET_TAIL_RIGHT])),
        (Controls { yaw: -1.0, ..UP }, bit(&[JET_NOSE_RIGHT, JET_TAIL_LEFT])),
        (Controls { pitch: 1.0, ..UP }, bit(&[JET_NOSE_DOWN, JET_TAIL_LEFT_UP, JET_TAIL_RIGHT_UP])),
        (Controls { pitch: -1.0, ..UP }, bit(&[JET_NOSE_UP, JET_TAIL_LEFT_DOWN, JET_TAIL_RIGHT_DOWN])),
        (Controls { roll: 1.0, ..UP }, bit(&[JET_TAIL_LEFT_DOWN, JET_TAIL_RIGHT_UP])),
        (Controls { roll: -1.0, ..UP }, bit(&[JET_TAIL_LEFT_UP, JET_TAIL_RIGHT_DOWN])),
        (Controls { forward: 1.0, boost: true, ..UP }, 0),
        (Controls { strafe: DEADZONE, lift: -DEADZONE, ..UP }, 0),
    ] {
        assert_eq!(step(&flying([0.0; 3]), &controls).craft.jets, jets, "{controls:?}");
    }
    let turning = after(&flying([0.0; 3]), &Controls { yaw: 1.0, ..UP }, 30);
    assert_eq!(step(&turning, &Controls { yaw: 1.0, ..UP }).craft.jets, 0, "a steady turn fires nothing");
    assert_eq!(step(&turning, &UP).craft.jets, bit(&[JET_NOSE_RIGHT, JET_TAIL_LEFT]), "stopping a turn does");
}

#[test]
fn controls_past_their_range_count_as_their_end_and_no_number_as_none() {
    let wild = Controls { forward: 9.0, strafe: -4.0, lift: f64::NAN, yaw: f64::INFINITY, pitch: -1e300, ..UP };
    let held = Controls { forward: 1.0, strafe: -1.0, lift: 0.0, yaw: 0.0, pitch: -1.0, ..UP };
    assert_eq!(wild.held(), held);
    assert_eq!(step(&flying([0.0; 3]), &wild), step(&flying([0.0; 3]), &held));
}
