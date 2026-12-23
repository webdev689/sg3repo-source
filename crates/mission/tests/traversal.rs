//! Run the traversal controls on the same 60 Hz rules as a room. No visual fixtures.
mod common;

use common::{FIRE, IDLE, PLAIN, Rig};
use mission::tables::Gun;
use mission::traversal::Travel;
use mission::{Act, Command, Held, Input, Step};

const RUN: Held = Held { z: 1.0, sprint: true, ..IDLE };
const RIGHT: Held = Held { x: 1., ..IDLE };
const LEFT: Held = Held { x: -1., ..IDLE };

fn pilot() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    rig.run.host.clear();
    rig.run.player.z = 200.;
    rig
}

fn yard(x: f64, z: f64, yaw: f64) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    rig.run.host.clear();
    (rig.run.player.x, rig.run.player.z, rig.run.player.yaw) = (x, z, yaw);
    rig
}

fn ledge(rig: &Rig) -> f64 {
    let state = mission::json::parse(&rig.run.state_json()).expect("game state");
    let motion = state.get("p").expect("pilot").get("motion").expect("motion");
    motion.get("ledge").expect("ledge").number().expect("height")
}

#[test]
fn jump_is_a_single_arc_with_an_airborne_shot_and_no_free_double_jump() {
    let mut rig = pilot();
    let ammo = rig.run.rounds(Gun::Crimson).unwrap();
    rig.run.tick(&Input { acts: vec![Act::Command(Command::Jump)], ..Input::default() });
    // The feet are off the deck on the tick after the one that hears the press.
    assert_eq!(rig.run.player.motion.height, 0.);
    rig.tick(IDLE);
    assert!(rig.run.player.motion.height > 0.1);
    rig.ticks(17, IDLE);
    let peak = rig.run.player;
    assert_eq!(peak.motion.kind, Travel::Jump);
    assert!((peak.motion.height - 1.05).abs() < 1e-8);
    assert!((peak.y - 2.66).abs() < 1e-8);
    rig.command(Command::Jump);
    rig.tick(FIRE);
    assert!(rig.run.player.motion.height < peak.motion.height);
    assert_eq!(rig.run.rounds(Gun::Crimson), Some(ammo - 1));
    rig.ticks(17, IDLE);
    assert_eq!(rig.run.player.motion.kind, Travel::Ground);
    assert_eq!(rig.run.player.motion.height, 0.0);
    assert_eq!(rig.run.player.y, 1.61);
    assert_eq!(rig.run.player.motion.landing, Some(Travel::Jump));
    rig.ticks(20, IDLE);
    assert_eq!(rig.run.player.motion.tick, 20);
    rig.tick(IDLE);
    assert_eq!(rig.run.player.motion.landing, None);
}

#[test]
fn a_slide_carries_forward_settles_low_and_can_be_broken_with_a_jump() {
    let mut rig = pilot();
    rig.run.player.x = -6.2; // The flat west lane runs alongside the well.
    rig.ticks(16, RUN);
    let start = rig.run.player.z;
    rig.command(Command::Crouch);
    rig.ticks(19, RUN);
    let slide = rig.run.player;
    assert_eq!(slide.motion.kind, Travel::Slide);
    assert!(slide.y < 0.9 && slide.z < start - 1.8);
    assert!(!rig.run.sprint);
    let mut leap = rig.run.clone();
    leap.command(Command::Jump);
    leap.tick(&Input::default());
    assert_eq!(leap.player.motion.kind, Travel::Jump);
    assert!(leap.player.vz < -6.0 && !leap.player.motion.low);
    rig.ticks(57, IDLE);
    let low = rig.run.player;
    assert_eq!(low.motion.kind, Travel::Ground);
    assert!(low.motion.low);
    assert!((low.y - 1.16).abs() < 0.01);
    let distance = start - low.z;
    assert!((distance - 7.5).abs() < 0.1, "{distance}");
    rig.command(Command::Crouch);
    rig.ticks(40, IDLE);
    assert!(!rig.run.player.motion.low);
    assert!((rig.run.player.y - 1.61).abs() < 1e-4);
}

#[test]
fn a_slide_eases_down_smoothly_turns_toward_the_look_and_rises_into_a_held_run() {
    let mut rig = pilot();
    rig.run.player.x = -6.2;
    rig.ticks(16, RUN);
    rig.command(Command::Crouch);
    let mut last = f64::INFINITY;
    for _ in 0..75 {
        rig.tick(RUN);
        let pilot = rig.run.player;
        assert_eq!(pilot.motion.kind, Travel::Slide);
        let speed = libm::hypot(pilot.vx, pilot.vz);
        // Never faster than the tick before, and never a jolt between two ticks.
        assert!(speed <= last + 1e-9 && (last == f64::INFINITY || last - speed < 0.13), "{last} {speed}");
        last = speed;
    }
    assert!(last > 2.9, "{last}");
    rig.tick(RUN);
    let run = rig.run.player;
    assert_eq!(run.motion.kind, Travel::Ground);
    assert!(!run.motion.low);
    rig.ticks(30, RUN);
    assert!(rig.run.sprint && libm::hypot(rig.run.player.vx, rig.run.player.vz) > 6.0);

    let mut turned = pilot();
    turned.run.player.x = -6.2;
    turned.ticks(16, RUN);
    turned.command(Command::Crouch);
    turned.tick(RUN);
    let yaw = turned.run.player.yaw;
    turned.run.player.yaw = yaw + 0.6;
    turned.ticks(30, IDLE);
    let slid = turned.run.player;
    let heading = libm::atan2(slid.vx, -slid.vz);
    // At most 1.8 rad/s toward the look, so half a second turns about 0.5 of the 0.6 asked.
    assert!(heading - yaw > 0.4 && heading - yaw < 0.6 + 1e-9, "{}", heading - yaw);
}

#[test]
fn barricades_block_at_ground_level_carry_the_climber_and_release_a_falling_pilot() {
    for (z, top, kind) in [(196.45, 1.2, Travel::Mantle), (197.44, 1.8, Travel::Climb)] {
        let mut rig = pilot();
        rig.run.player.x = -9.15;
        rig.run.player.z = z;
        rig.run.player.yaw = -core::f64::consts::FRAC_PI_2;
        rig.ticks(12, RUN);
        assert!(rig.run.player.x > -9.5);
        let ammo = rig.run.rounds(Gun::Crimson);
        rig.command(Command::Jump);
        let plant = if kind == Travel::Mantle { 30 } else { 50 };
        rig.ticks(plant - 1, FIRE);
        assert_eq!(rig.run.player.motion.kind, kind);
        assert!(rig.run.player.motion.height > 0.3);
        assert_eq!(rig.run.rounds(Gun::Crimson), ammo);
        rig.command(Command::Jump);
        rig.command(Command::Crouch);
        rig.tick(IDLE);
        assert_eq!(rig.run.player.motion.kind, Travel::Ground);
        assert_eq!(rig.run.player.motion.height, top);
        assert!(!rig.run.player.motion.low);
        assert!(rig.run.player.x < -9.66);
        rig.until(0.8, RUN, |run| run.player.motion.kind == Travel::Fall);
        rig.until(0.8, RUN, |run| run.player.motion.kind == Travel::Ground);
        let me = rig.run.player;
        assert!(me.x < -10.6);
        assert_eq!(me.motion.height, mission::maze::deck(me.x, me.z));
    }
}

#[test]
fn optional_pack_survives_a_save_and_cannot_refire_until_recharged() {
    let mut rig = pilot();
    assert!(!rig.run.profile.boost_pack);
    // Standing at the old rack can no longer grant a pack.
    rig.run.player.x = -6.;
    rig.run.player.z = 196.;
    rig.tick(IDLE);
    assert!(!rig.run.profile.boost_pack);
    rig.command(Command::SelectBoost);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    rig.ticks(144, IDLE);
    assert!(rig.run.profile.boost_pack);
    let save = rig.log.last_save();
    assert!(save.boost_pack);
    let mut resumed = Rig::new(save, PLAIN);
    resumed.start(Step::Pad);
    resumed.command(Command::Jump);
    resumed.ticks(19, IDLE);
    let launch = resumed.run.player.z;
    resumed.command(Command::Jump);
    resumed.tick(IDLE);
    assert_eq!(resumed.run.player.motion.kind, Travel::Boost);
    let stamina = resumed.run.player.stam;
    // A midair boost launches from the current apex. Thrust builds on the way up.
    assert_eq!(resumed.run.player.motion.tick, 15);
    assert!((resumed.run.player.motion.height - 1.05).abs() < 1e-8);
    for _ in 0..24 {
        resumed.command(Command::Jump);
        resumed.tick(IDLE);
    }
    assert_eq!(resumed.run.player.motion.kind, Travel::Boost);
    assert!(resumed.run.player.vz < -8.0);
    assert!(resumed.run.player.motion.height > 2.4);
    assert_eq!(resumed.run.player.stam, stamina);
    resumed.ticks(39, IDLE);
    assert_eq!(resumed.run.player.motion.kind, Travel::Boost);
    assert!((resumed.run.player.motion.height - 1.05).abs() < 1e-8);
    resumed.until(0.4, IDLE, |run| run.player.motion.kind == Travel::Ground);
    assert_eq!(resumed.run.player.motion.landing, Some(Travel::Boost));
    let reach = launch - resumed.run.player.z;
    assert!((11.0..14.0).contains(&reach), "coast from ignition measured {reach} m");
    assert_eq!(resumed.run.player.motion.kind, Travel::Ground);
    resumed.command(Command::Jump);
    resumed.ticks(10, IDLE);
    resumed.command(Command::Jump);
    resumed.tick(IDLE);
    assert_eq!(resumed.run.player.motion.kind, Travel::Jump);
    resumed.ticks(110, IDLE);
    resumed.command(Command::Jump);
    resumed.ticks(10, IDLE);
    resumed.command(Command::Jump);
    resumed.tick(IDLE);
    assert_eq!(resumed.run.player.motion.kind, Travel::Boost);
}

#[test]
fn quick_double_tap_follows_the_packs_authored_rise_travel_and_contact() {
    let mut rig = yard(32., -95., 0.);
    rig.run.profile.boost_pack = true;
    rig.command(Command::Jump);
    rig.ticks(6, IDLE);
    let from = rig.run.player.motion.height;
    assert!(from > 0.4);
    rig.command(Command::Jump);
    rig.tick(IDLE);
    assert_eq!(rig.run.player.motion.kind, Travel::Boost);
    assert_eq!(rig.log.count("dash"), 1);
    // Native travel.cjs frame, forward pixels, rise pixels from where the pack fired.
    let mut last = 5;
    for (frame, forward, rise) in [
        (5, 0., 0.),
        (7, 5., 11.8),
        (10, 19., 30.),
        (13, 36.8, 38.5),
        (15, 49.3, 40.),
        (19, 74., 35.4),
        (22, 91., 25.7),
        (24, 101., 15.3),
        (26, 110., 0.),
    ] {
        rig.ticks((frame - last) * 3, IDLE);
        last = frame;
        let me = rig.run.player;
        assert!((me.z + 95. + forward * 0.1).abs() < 1e-8, "frame {frame}: {}", me.z);
        assert!((me.motion.height - from - rise * 1.05 / 24.).abs() < 1e-8, "frame {frame}: {:?}", me.motion);
        assert_eq!(me.motion.kind, Travel::Boost);
    }
    rig.until(0.4, IDLE, |run| run.player.motion.kind == Travel::Ground);
    assert_eq!(rig.log.count("dash"), 1);
    assert_eq!(rig.run.player.motion.landing, Some(Travel::Boost));
    assert!(rig.run.state_json().contains(r#""landing":"boost""#));
    let mut again = rig.run.clone();
    again.command(Command::Jump);
    again.tick(&Input::default());
    assert_eq!(again.player.motion.kind, Travel::Jump);
    assert_eq!(again.player.motion.landing, None);
    rig.ticks(23, IDLE);
    assert_eq!(rig.run.player.motion.tick, 23);
    rig.tick(IDLE);
    assert_eq!(rig.run.player.motion.landing, None);
}

#[test]
fn an_uphill_jump_pushes_off_the_last_planted_foot() {
    let mut rig = pilot();
    (rig.run.player.x, rig.run.player.yaw) = (11.5, 0.);
    rig.command(Command::Jump);
    rig.tick(RIGHT);
    let me = rig.run.player;
    assert!(me.x > 11.5);
    assert_eq!(me.motion.kind, Travel::Jump);
    assert_eq!(me.motion.height, mission::maze::deck(me.x, me.z));
    rig.tick(RIGHT);
    let me = rig.run.player;
    assert!(me.motion.height > mission::maze::deck(me.x, me.z) + 0.09);
}

#[test]
fn the_pack_starts_its_own_landing_early_on_raised_cover() {
    let mut rig = yard(16., -97.5, 0.);
    rig.run.profile.boost_pack = true;
    rig.command(Command::Jump);
    rig.ticks(6, IDLE);
    rig.command(Command::Jump);
    rig.until(1.1, IDLE, |run| run.player.motion.kind == Travel::Ground);
    let landing = rig.run.player.motion;
    assert_eq!(landing.kind, Travel::Ground);
    assert_eq!(landing.landing, Some(Travel::Boost));
    assert_eq!(landing.tick, 0);
    assert_eq!(landing.height, 1.2);
}

#[test]
fn a_low_ceiling_cuts_the_ascent_and_the_boost_settles_on_real_contact() {
    let mut rig = pilot();
    rig.run.profile.boost_pack = true;
    rig.run.player.x = -6.2;
    rig.command(Command::Jump);
    rig.ticks(19, IDLE);
    rig.command(Command::Jump);
    rig.until(0.5, IDLE, |run| run.state_json().contains(r#""clipped":true"#));
    let top = rig.run.player.motion.height;
    assert!(top < 2.8);
    rig.tick(IDLE);
    assert!(rig.run.player.motion.height < top);
    rig.until(0.65, IDLE, |run| run.player.motion.kind == Travel::Ground);
    assert_eq!(rig.run.player.motion.landing, Some(Travel::Boost));
    assert!(!rig.run.state_json().contains(r#""clipped":true"#));
}

#[test]
fn raised_sights_keep_firing_with_all_five_weapons() {
    for gun in [Gun::Crimson, Gun::Jovian, Gun::Saturnian, Gun::Dorset, Gun::Gatling] {
        let mut rig = Rig::kestrel(PLAIN);
        rig.run.profile.starter = Some(if gun == Gun::Gatling { Gun::Dorset } else { gun });
        rig.start(Step::Vault);
        rig.run.gun = Some(gun);
        let aim = Held { aim: true, ..IDLE };
        rig.ticks(20, aim);
        let mag = rig.run.rounds(gun).unwrap();
        assert!(rig.run.aim > 0.98);
        rig.tick(Held { fire: true, ..aim });
        assert_eq!(rig.run.rounds(gun), Some(mag - 1));
        assert!(rig.run.aim > 0.98);
        rig.until(1.6, Held { fire: true, ..aim }, |run| run.rounds(gun) == Some(mag - 3));
        assert!(rig.run.aim > 0.98);
        rig.ticks(35, aim);
        assert_eq!(rig.run.rounds(gun), Some(mag - 3));
        assert!(rig.run.aim > 0.98);
    }
}

#[test]
fn forward_jump_catches_a_lip_and_stops_at_a_bulkhead() {
    let mut rig = pilot();
    rig.run.player.x = 18.4;
    rig.run.player.z = 196.;
    rig.run.player.yaw = core::f64::consts::FRAC_PI_2;
    rig.command(Command::Jump);
    rig.tick(RUN);
    assert_eq!(rig.run.player.motion.kind, Travel::Jump);
    rig.until(0.6, RUN, |run| run.player.motion.kind == Travel::Mantle);
    rig.until(0.6, RUN, |run| run.player.motion.kind == Travel::Ground);
    assert!((rig.run.player.motion.height - 1.27).abs() < 1e-8);
    let mut rig = pilot();
    rig.run.player.yaw = core::f64::consts::FRAC_PI_2;
    rig.run.player.z = 192.5;
    rig.run.player.x = 19.8;
    rig.run.profile.boost_pack = true;
    rig.command(Command::Jump);
    rig.ticks(13, RUN);
    rig.command(Command::Jump);
    rig.ticks(68, RUN);
    assert!(rig.run.player.x < 20.6);
    assert_eq!(rig.run.player.motion.kind, Travel::Ground);
}

#[test]
fn an_uncommitted_reload_gives_way_to_a_climb_without_free_ammo() {
    let mut rig = pilot();
    rig.run.player.x = 19.;
    rig.run.player.z = 196.;
    rig.run.player.yaw = core::f64::consts::FRAC_PI_2;
    rig.tick(FIRE);
    let rounds = rig.run.rounds(Gun::Crimson);
    rig.ticks(20, IDLE);
    rig.command(Command::Reload);
    rig.ticks(5, IDLE);
    rig.command(Command::Jump);
    rig.tick(IDLE);
    assert_eq!(rig.run.player.motion.kind, Travel::Mantle);
    rig.ticks(29, IDLE);
    assert!((rig.run.player.motion.height - 1.27).abs() < 1e-8);
    assert_eq!(rig.run.rounds(Gun::Crimson), rounds);
}

#[test]
fn strafe_and_oblique_jumps_find_both_grips_without_turning_the_camera() {
    for (step, z, held, kind, ticks, top) in [
        (Step::Breach, 196., RIGHT, Travel::Mantle, 30, 1.27),
        (Step::Survivors, 70., Held { z: 0.5, ..RIGHT }, Travel::Climb, 50, 1.84),
    ] {
        let mut rig = pilot();
        if step == Step::Survivors {
            rig.start(step);
            rig.at_archive();
            rig.run.host.clear();
        }
        (rig.run.player.x, rig.run.player.z, rig.run.player.yaw) = (19.5, z, 0.);
        rig.command(Command::Jump);
        rig.tick(held);
        assert_eq!(rig.run.player.motion.kind, kind);
        assert_eq!(rig.run.player.stam, 88.);
        rig.ticks(ticks - 1, IDLE);
        let me = rig.run.player;
        assert_eq!(me.yaw, 0.);
        assert_eq!(me.motion.kind, Travel::Ground);
        assert_eq!(me.motion.height, top);
        assert!(me.x >= 20.275 + 0.23 && me.x <= 21.725 - 0.23);
        if held.z > 0. {
            assert!(me.z < z);
        }
    }
}

#[test]
fn a_jump_while_moving_along_a_face_still_uses_the_grip_in_view() {
    let mut rig = pilot();
    (rig.run.player.x, rig.run.player.z, rig.run.player.yaw) = (19.5, 196., core::f64::consts::FRAC_PI_2);
    rig.tick(RIGHT);
    assert_eq!(ledge(&rig), 1.27);
    rig.command(Command::Jump);
    rig.tick(RIGHT);
    assert_eq!(rig.run.player.motion.kind, Travel::Mantle);
}

#[test]
fn backing_off_at_any_speed_clears_the_hint_and_leaves_jump_free() {
    for z in [-0.01, -0.284, -0.3, -0.31, -1.] {
        let mut rig = yard(8.44, -94.9, 0.);
        rig.tick(IDLE);
        assert_eq!(ledge(&rig), 1.8);
        let retreat = Held { z, ..IDLE };
        rig.ticks(16, retreat);
        assert!(rig.run.player.vz > 0.);
        assert_eq!(ledge(&rig), 0., "input {z}");
        rig.command(Command::Jump);
        rig.tick(retreat);
        assert_eq!(rig.run.player.motion.kind, Travel::Jump, "input {z}");
    }
}

#[test]
fn a_strafe_away_from_a_face_in_view_clears_the_hint_and_leaves_jump_free() {
    for side in [-1., 1.] {
        let mut rig = yard(6.15 * side, -95.1, 1.17809 * side);
        rig.tick(IDLE);
        assert_eq!(ledge(&rig), 1.2);
        let retreat = Held { x: side, ..IDLE };
        rig.tick(retreat);
        assert!(rig.run.player.vz > 0.);
        assert_eq!(ledge(&rig), 0.);
        rig.command(Command::Jump);
        rig.tick(retreat);
        assert_eq!(rig.run.player.motion.kind, Travel::Jump);
    }
}

#[test]
fn turning_and_jumping_together_rechecks_the_face_even_with_some_forward_input() {
    let mut rig = pilot();
    (rig.run.player.x, rig.run.player.z, rig.run.player.yaw) = (19.5, 196., 0.);
    rig.tick(RIGHT);
    assert_eq!(ledge(&rig), 1.27);
    // After the turn, the left strafe carries us away from the sill despite a slight forward press.
    for (held, kind) in [(IDLE, Travel::Mantle), (Held { z: 0.2, ..LEFT }, Travel::Jump)] {
        let mut run = rig.run.clone();
        run.tick(&Input {
            held,
            look: Some((core::f64::consts::FRAC_PI_3, 0.)),
            acts: vec![Act::Command(Command::Jump)],
        });
        assert_eq!(run.player.motion.kind, kind);
    }
}

#[test]
fn light_side_input_aims_an_explicit_grab_without_triggering_an_air_catch() {
    let mut rig = pilot();
    (rig.run.player.x, rig.run.player.z, rig.run.player.yaw) = (19.5, 196., 0.);
    let light = Held { x: 0.284, ..IDLE };
    let mut airborne = rig.run.clone();
    airborne.command(Command::Jump);
    airborne.tick(&Input::default());
    airborne.tick(&Input { held: light, ..Input::default() });
    assert_eq!(airborne.player.motion.kind, Travel::Jump);
    rig.tick(light);
    assert_eq!(ledge(&rig), 1.27);
    rig.command(Command::Jump);
    rig.tick(light);
    assert_eq!(rig.run.player.motion.kind, Travel::Mantle);
}

#[test]
fn a_sideways_jump_catches_only_while_pressing_in_and_a_second_tap_still_ignites_first() {
    let mut rig = pilot();
    rig.run.profile.boost_pack = true;
    (rig.run.player.x, rig.run.player.z, rig.run.player.yaw) = (19.5, 196., 0.);
    rig.command(Command::Jump);
    rig.ticks(4, IDLE);
    let mut boost = rig.run.clone();
    let mut away = rig.run.clone();
    rig.tick(RIGHT);
    assert_eq!(rig.run.player.motion.kind, Travel::Mantle);
    away.player.yaw = core::f64::consts::FRAC_PI_2;
    away.tick(&Input { held: Held { z: -1., ..IDLE }, ..Input::default() });
    assert_eq!(away.player.motion.kind, Travel::Jump);
    boost.player.yaw = core::f64::consts::FRAC_PI_2;
    boost.command(Command::Jump);
    let input = Input { held: RUN, ..Input::default() };
    boost.tick(&input);
    assert_eq!(boost.player.motion.kind, Travel::Boost);
    boost.tick(&input);
    assert_eq!(boost.player.motion.kind, Travel::Mantle);
    assert_eq!(boost.player.stam, 64.);
}

#[test]
fn a_falling_pilot_can_reach_back_for_the_panel_only_after_dropping_below_it() {
    let mut rig = pilot();
    (rig.run.player.x, rig.run.player.z, rig.run.player.yaw) = (9.1, 196.45, 0.);
    rig.command(Command::Jump);
    rig.ticks(30, RIGHT);
    assert_eq!(rig.run.player.motion.height, 1.2);
    rig.until(0.6, LEFT, |run| run.player.motion.kind == Travel::Fall);
    rig.tick(RIGHT);
    assert_eq!(rig.run.player.motion.kind, Travel::Fall);
    rig.until(0.3, RIGHT, |run| run.player.motion.kind == Travel::Mantle);
    rig.until(0.6, IDLE, |run| run.player.motion.kind == Travel::Ground);
    assert_eq!(rig.run.player.motion.height, 1.2);
}

#[test]
fn a_hand_can_see_past_the_rib_without_a_shoulder_fitting_and_a_jump_cannot_bypass_the_well() {
    let mut rig = pilot();
    // The centre ray meets the sill just past the corner. The pilot would pass through the adjacent rib.
    (rig.run.player.x, rig.run.player.z, rig.run.player.yaw) = (19.75, 193.36, 0.);
    rig.command(Command::Jump);
    rig.tick(Held { z: -0.15, ..RIGHT });
    assert_eq!(rig.run.player.motion.kind, Travel::Jump);
    let mut rig = pilot();
    (rig.run.player.x, rig.run.player.z, rig.run.player.yaw) = (5.68, 196.5, 0.);
    rig.command(Command::Jump);
    rig.ticks(24, IDLE);
    assert!(2.4 - rig.run.player.motion.height < 1.95);
    for _ in 0..36 {
        rig.tick(LEFT);
        assert!(!rig.run.player.motion.climbing());
        assert!(rig.run.player.x > 5.);
    }
}

#[test]
fn orbital_damage_releases_the_grip_before_the_feet_plant() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    rig.run.host.clear();
    (rig.run.player.x, rig.run.player.z, rig.run.player.pitch) = (16.48, -90., 0.);
    rig.command(Command::SelectStrike);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    rig.ticks(127, IDLE);
    rig.run.player.z = -106.8;
    rig.command(Command::Jump);
    rig.ticks(17, IDLE);
    assert_eq!(rig.run.player.motion.kind, Travel::Mantle);
    assert_eq!(rig.run.cover_at(16.48, -108.), 0.);
    rig.tick(IDLE);
    assert_eq!(rig.run.player.motion.kind, Travel::Fall);
    rig.until(0.6, IDLE, |run| run.player.motion.kind == Travel::Ground);
    assert_eq!(rig.run.player.motion.height, 0.);
}
