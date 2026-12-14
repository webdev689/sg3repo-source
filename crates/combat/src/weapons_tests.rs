use crate::aim::{Aim, PITCH_LIMIT, RAISE_TICKS};
use crate::blade::{Blade, CHAIN_RESTS, LANDS_TICKS, SWING_TICKS, Way};
use crate::rifle::{Action, FRAME_TICKS, HIT_FRAME, PLACEHOLDER_ROUNDS, RELOAD_TICKS, Rifle, SHOT_FRAMES};

/// The blade moved on `ticks` ticks, the button neither pressed nor held; answers how many blows landed.
fn rest(blade: &mut Blade, ticks: u32) -> usize {
    (0..ticks).filter(|_| blade.update(false, false)).count()
}

#[test]
fn a_press_swings_once_the_side_cut_first_its_blow_landing_as_the_third_frame_begins() {
    let mut blade = Blade::REST;
    assert!(!blade.update(true, false));
    assert_eq!((blade.way, blade.swinging), (Way::Left, Some(0)));
    assert_eq!(rest(&mut blade, LANDS_TICKS - 1), 0);
    assert!(blade.update(false, false), "the blow lands on its tick");
    assert_eq!(rest(&mut blade, SWING_TICKS - LANDS_TICKS - 1), 0);
    assert!(blade.swinging.is_some());
    rest(&mut blade, 1);
    assert_eq!((blade.swinging, blade.swings), (None, 1));
}

#[test]
fn held_the_blade_swings_again_as_each_swing_ends_and_a_press_once_the_blow_has_landed_swings_at_once() {
    let mut held = Blade::REST;
    held.update(false, true);
    for _ in 0..SWING_TICKS {
        held.update(false, true);
    }
    assert_eq!((held.way, held.swinging, held.swings), (Way::Down, Some(0), 2));
    let mut pressed = Blade::REST;
    pressed.update(true, false);
    rest(&mut pressed, 25);
    pressed.update(true, false);
    assert_eq!(pressed.swinging, Some(26), "a press before the follow-through is not a swing");
    pressed.update(true, false);
    assert_eq!((pressed.swinging, pressed.way), (Some(0), Way::Down), "a press in the follow-through swings at once");
}

#[test]
fn put_away_mid_swing_the_blade_stops_at_once() {
    let mut blade = Blade::REST;
    blade.update(true, false);
    blade.cancel();
    assert_eq!(blade.swinging, None);
}

#[test]
fn the_swings_chain_side_cut_overhead_and_thrust_and_start_over_after_a_second_without_a_swing() {
    let mut blade = Blade::REST;
    let ways: Vec<Way> = (0..4)
        .map(|_| {
            blade.update(true, false);
            let way = blade.way;
            rest(&mut blade, SWING_TICKS);
            way
        })
        .collect();
    assert_eq!(ways, [Way::Left, Way::Down, Way::Up, Way::Left]);
    rest(&mut blade, CHAIN_RESTS - 2);
    blade.update(true, false);
    assert_eq!(blade.way, Way::Down, "a swing the tick before a second's rest goes on with the chain");
    rest(&mut blade, SWING_TICKS + CHAIN_RESTS - 1);
    blade.update(true, false);
    assert_eq!(blade.way, Way::Left, "a second's rest starts it over");
    assert_eq!(blade.swings, 6);
}

#[test]
fn a_click_fires_one_round_shown_at_once_on_its_shot_frame_and_the_frames_settle_back_to_rest() {
    let mut rifle = Rifle::LOADED;
    assert!(rifle.fire());
    assert_eq!(rifle.frame, HIT_FRAME);
    assert!(rifle.step(), "the round's shot shows on the tick of the click");
    assert!(!rifle.step());
    for _ in 2..(SHOT_FRAMES - HIT_FRAME) * FRAME_TICKS - 1 {
        rifle.step();
    }
    assert_eq!((rifle.action, rifle.frame), (Action::Firing, SHOT_FRAMES - 1));
    rifle.step();
    assert_eq!((rifle.action, rifle.frame, rifle.spent), (Action::Idle, 0, 1));
}

#[test]
fn semi_automatic_a_second_click_fires_once_the_last_round_has_shown_its_frames_never_sooner() {
    let mut rifle = Rifle::LOADED;
    rifle.fire();
    rifle.step();
    for _ in 1..4 {
        assert!(!rifle.fire());
        rifle.step();
    }
    assert!(rifle.fire(), "a tick short of its frame is in the slack");
    assert_eq!(rifle.spent, 2);
    let shots = (0..2 * FRAME_TICKS).filter(|_| rifle.step()).count();
    assert_eq!(shots, 1);
}

/// The frames `rifle` shows over `count` of its frames, clicking at each when `clicking`.
fn frames_shown(rifle: &mut Rifle, count: u32, clicking: bool) -> Vec<u32> {
    (0..count)
        .map(|_| {
            if clicking {
                rifle.fire();
            }
            let frame = rifle.frame;
            (0..FRAME_TICKS).for_each(|_| _ = rifle.step());
            frame
        })
        .collect()
}

#[test]
fn a_single_click_runs_the_shot_its_flicker_and_the_settle_and_clicks_kept_coming_run_the_shot_and_flicker_round() {
    let (mut idle, mut clicked) = (Rifle::LOADED, Rifle::LOADED);
    assert_eq!(frames_shown(&mut idle, 1, false), [0]);
    let mut single = Rifle::LOADED;
    single.fire();
    assert_eq!(frames_shown(&mut single, 6, false), [1, 2, 3, 4, 5, 0]);
    assert_eq!(frames_shown(&mut clicked, 6, true), [1, 2, 1, 2, 1, 2]);
}

/// The rifle stepped until it is no longer firing.
fn settle(rifle: &mut Rifle) {
    while rifle.action == Action::Firing {
        rifle.step();
    }
}

#[test]
fn the_last_round_changes_the_magazine_over_the_reload_and_nothing_fires_through_it() {
    let mut rifle = Rifle::LOADED;
    for round in 0..PLACEHOLDER_ROUNDS {
        assert!(rifle.fire(), "round {round}");
        (0..2 * FRAME_TICKS).for_each(|_| _ = rifle.step());
    }
    assert!(!rifle.fire());
    settle(&mut rifle);
    assert_eq!((rifle.action, rifle.spent), (Action::Reloading, PLACEHOLDER_ROUNDS));
    assert!(!rifle.fire());
    for _ in 1..RELOAD_TICKS {
        rifle.step();
    }
    assert_eq!(rifle.spent, PLACEHOLDER_ROUNDS, "the counter shows the empty magazine until the new one is in");
    rifle.step();
    assert_eq!((rifle.action, rifle.spent), (Action::Idle, 0));
    assert!(rifle.fire());
}

#[test]
fn the_reload_key_changes_a_magazine_with_a_round_gone_and_not_a_full_one() {
    let mut rifle = Rifle::LOADED;
    rifle.reload();
    assert_eq!(rifle.action, Action::Idle);
    rifle.fire();
    settle(&mut rifle);
    rifle.reload();
    assert_eq!((rifle.action, rifle.spent), (Action::Reloading, 1));
    (0..RELOAD_TICKS).for_each(|_| _ = rifle.step());
    assert_eq!((rifle.action, rifle.spent), (Action::Idle, 0));
}

#[test]
fn the_reload_key_during_a_shot_holds_the_rounds_left_and_stops_the_run_changing_as_the_shot_settles() {
    let mut rifle = Rifle::LOADED;
    rifle.fire();
    (0..2 * FRAME_TICKS).for_each(|_| _ = rifle.step());
    rifle.reload();
    assert!(!rifle.fire());
    assert_eq!(rifle.spent, 1);
    settle(&mut rifle);
    assert_eq!((rifle.action, rifle.spent), (Action::Reloading, 1));
}

#[test]
fn held_the_rifle_rises_to_its_sights_and_lowers_let_go_and_a_reload_or_a_run_leaves_them_at_once() {
    let mut aim = Aim::DOWN;
    for _ in 0..RAISE_TICKS + 5 {
        aim.step(true, true, false, false);
    }
    assert_eq!((aim.holding, aim.raised), (true, RAISE_TICKS));
    aim.step(false, true, false, false);
    assert_eq!((aim.holding, aim.raised), (false, RAISE_TICKS - 1));
    aim.step(true, true, true, false);
    assert_eq!((aim.holding, aim.raised), (true, 0), "third person holds its aim through the reload");
    aim.step(true, true, false, false);
    assert_eq!(aim.raised, 1, "and the rifle comes back up after it");
    aim.step(true, true, false, true);
    assert_eq!((aim.holding, aim.raised), (false, 0));
    aim.step(true, false, false, false);
    assert_eq!((aim.holding, aim.raised), (false, 0), "only the rifle aims");
}

#[test]
fn the_aim_looks_where_the_player_does_its_bearing_wrapped_and_its_tilt_held_to_its_limit() {
    let mut aim = Aim::DOWN;
    aim.look(4.0, -0.3);
    assert_eq!((aim.yaw, aim.pitch), (4.0 - 2.0 * core::f64::consts::PI, -0.3));
    aim.look(-1.0, 2.0);
    assert_eq!((aim.yaw, aim.pitch), (-1.0, PITCH_LIMIT));
    aim.look(f64::NAN, f64::NEG_INFINITY);
    assert_eq!((aim.yaw, aim.pitch), (0.0, 0.0), "a look that is no number is level north");
    assert!(Aim::looks(core::f64::consts::PI, -PITCH_LIMIT) && !Aim::looks(-core::f64::consts::PI, 0.0));
}
