use crate::arms::{Arms, ArmsControls, Ask, Button, Moving, Weapon};
use crate::blade::Way;
use crate::rifle::Action;
use crate::{Controls, Fighter, step};
use walker::agreement::START;
use walker::{Body, Mode, Pose};

const PRESS: Button = Button { pressed: true, held: true };
const HOLD: Button = Button { pressed: false, held: true };
const BLADE: u32 = Weapon::Blade.draw_ticks();
const RIFLE: u32 = Weapon::Rifle.draw_ticks();

fn asking(ask: Ask) -> ArmsControls {
    ArmsControls { ask, ..ArmsControls::default() }
}

/// The arms after `ticks` ticks of `controls`, the body not running.
fn held(mut arms: Arms, controls: ArmsControls, ticks: u32) -> Arms {
    for _ in 0..ticks {
        arms = arms.step(&controls, false, 0.0);
    }
    arms
}

/// The arms after a tick of `controls`, then `ticks` with nothing held.
fn then(arms: Arms, controls: ArmsControls, ticks: u32) -> Arms {
    held(arms.step(&controls, false, 0.0), ArmsControls::default(), ticks)
}

/// Arms with `weapon` drawn and ready.
fn drawn(weapon: Weapon) -> Arms {
    then(Arms::STOWED, asking(Ask::Key(weapon)), weapon.draw_ticks())
}

#[test]
fn a_weapon_is_drawn_from_where_it_is_stowed_through_its_draw_into_the_hand() {
    let arms = Arms::STOWED.step(&asking(Ask::Key(Weapon::Blade)), false, 0.0);
    assert_eq!(arms.moving, Some(Moving { weapon: Weapon::Blade, draw: true, ticks: 1 }), "the ask's tick counts");
    assert_eq!((arms.hand, arms.ready()), (None, None));
    let almost = held(arms, ArmsControls::default(), BLADE - 2);
    assert_eq!(almost.ready(), None);
    let arms = almost.step(&ArmsControls::default(), false, 0.0);
    assert_eq!((arms.hand, arms.ready(), arms.moving), (Some(Weapon::Blade), Some(Weapon::Blade), None));
}

#[test]
fn asked_for_another_weapon_the_one_in_hand_is_holstered_first_then_the_other_drawn() {
    let arms = then(drawn(Weapon::Blade), asking(Ask::Key(Weapon::Rifle)), BLADE - 1);
    assert_eq!(arms.moving, Some(Moving { weapon: Weapon::Rifle, draw: true, ticks: 0 }));
    assert_eq!(arms.hand, None, "the blade is stowed");
    let arms = held(arms, ArmsControls::default(), RIFLE);
    assert_eq!((arms.ready(), arms.last), (Some(Weapon::Rifle), Weapon::Rifle));
}

#[test]
fn a_weapons_own_key_puts_it_away_and_the_ready_key_draws_the_last_one_again() {
    let arms = then(drawn(Weapon::Rifle), asking(Ask::Key(Weapon::Rifle)), RIFLE);
    assert_eq!((arms.hand, arms.moving, arms.wanted), (None, None, None));
    let arms = then(arms, asking(Ask::Ready), RIFLE);
    assert_eq!(arms.ready(), Some(Weapon::Rifle));
    assert_eq!(arms.step(&asking(Ask::Ready), false, 0.0).wanted, None);
}

#[test]
fn a_weapon_or_empty_hands_wanted_outright_comes_and_wanting_the_one_in_hand_keeps_it() {
    let arms = then(Arms::STOWED, asking(Ask::Want(Some(Weapon::Rifle))), RIFLE);
    assert_eq!(arms.ready(), Some(Weapon::Rifle));
    let twice = held(arms, asking(Ask::Want(Some(Weapon::Rifle))), 3);
    assert_eq!(twice.ready(), Some(Weapon::Rifle), "wanting the weapon in hand again keeps it");
    let arms = then(arms, asking(Ask::Want(None)), RIFLE);
    assert_eq!((arms.hand, arms.moving), (None, None));
}

#[test]
fn a_click_with_empty_hands_draws_the_last_weapon_and_swings_it_as_the_draw_ends() {
    let arms = then(Arms::STOWED, ArmsControls { swing: PRESS, ..ArmsControls::default() }, BLADE - 1);
    assert_eq!((arms.wanted, arms.ready(), arms.blade.swings), (Some(Weapon::Blade), None, 0));
    let arms = arms.step(&ArmsControls::default(), false, 0.0);
    assert_eq!((arms.ready(), arms.blade.swings, arms.blade.way), (Some(Weapon::Blade), 1, Way::Left));
    assert_eq!(arms.kept, None);
}

#[test]
fn a_fire_kept_through_the_rifles_draw_fires_as_it_comes_and_a_swing_kept_for_it_does_nothing() {
    let arms = drawn(Weapon::Blade).step(&asking(Ask::Key(Weapon::Rifle)), false, 0.0);
    let swung = then(arms, ArmsControls { swing: PRESS, ..ArmsControls::default() }, BLADE + RIFLE);
    assert_eq!((swung.ready(), swung.rifle.spent, swung.kept), (Some(Weapon::Rifle), 0, None));
    let arms = then(arms, ArmsControls { fire: PRESS, ..ArmsControls::default() }, BLADE + RIFLE - 3);
    assert_eq!((arms.ready(), arms.did.pulled), (None, false));
    let arms = arms.step(&ArmsControls::default(), false, 0.0);
    assert_eq!((arms.ready(), arms.rifle.spent), (Some(Weapon::Rifle), 1));
    assert!(arms.did.pulled && arms.did.shot, "the kept click fires on the tick the rifle comes");
}

#[test]
fn held_fire_pulls_the_trigger_as_each_shot_settles() {
    let mut arms = drawn(Weapon::Rifle).step(&ArmsControls { fire: PRESS, ..ArmsControls::default() }, false, 0.0);
    let mut pulls = Vec::from([0]);
    for tick in 1..60 {
        arms = arms.step(&ArmsControls { fire: HOLD, ..ArmsControls::default() }, false, 0.0);
        if arms.did.pulled {
            pulls.push(tick);
        }
    }
    assert_eq!(pulls, [0, 25, 50]);
}

#[test]
fn putting_the_blade_away_mid_swing_stops_it_at_once() {
    let arms = then(drawn(Weapon::Blade), ArmsControls { swing: PRESS, ..ArmsControls::default() }, 5);
    assert!(arms.blade.swinging.is_some());
    let arms = arms.step(&asking(Ask::Key(Weapon::Blade)), false, 0.0);
    assert_eq!(arms.blade.swinging, None);
}

#[test]
fn each_weapons_button_does_nothing_with_the_other_in_hand_and_the_reload_only_reloads_the_rifle() {
    let everything = ArmsControls { swing: PRESS, fire: PRESS, aim: true, reload: true, ..ArmsControls::default() };
    let blade = drawn(Weapon::Blade).step(&everything, false, 0.0);
    assert_eq!((blade.rifle.spent, blade.rifle.action, blade.aim.raised), (0, Action::Idle, 0));
    assert_eq!(blade.blade.swings, 1);
    let rifle = drawn(Weapon::Rifle).step(&everything, false, 0.0);
    assert_eq!((rifle.blade.swings, rifle.rifle.spent, rifle.aim.raised), (0, 1, 1));
}

#[test]
fn the_reload_key_changes_the_rifles_magazine_while_it_is_in_hand() {
    let fired = then(drawn(Weapon::Rifle), ArmsControls { fire: PRESS, ..ArmsControls::default() }, 40);
    let arms = fired.step(&ArmsControls { reload: true, ..ArmsControls::default() }, false, 0.0);
    assert_eq!((arms.rifle.action, arms.rifle.spent), (Action::Reloading, 1));
}

#[test]
fn a_running_body_lowers_the_aim_and_one_whose_next_step_is_not_finite_is_kept_as_it_was() {
    let aiming = ArmsControls { aim: true, ..ArmsControls::default() };
    let arms = held(drawn(Weapon::Rifle), aiming, 10);
    let run =
        Controls { walker: walker::Controls { forward: 1.0, run: true, ..walker::Controls::default() }, arms: aiming };
    let mut fighter = Fighter { body: START, arms };
    for _ in 0..60 {
        fighter = step(&fighter, &run, &[]);
    }
    assert_eq!(fighter.body.pose(), Pose::Running);
    assert_eq!((fighter.arms.aim.holding, fighter.arms.aim.raised), (false, 0));
    let edge = Body { x: f64::MAX, vx: f64::MAX, mode: Mode::Air, ..START };
    let push = Controls { walker: walker::Controls { forward: 1.0, ..walker::Controls::default() }, arms: aiming };
    assert!(!walker::step(&edge, &push.walker, &[]).is_finite(), "the walker's own step is not finite");
    let kept = step(&Fighter { body: edge, arms }, &push, &[]);
    assert_eq!(kept.body, edge);
    assert_eq!(kept.arms.aim.raised, 11, "the arms step all the same");
}
