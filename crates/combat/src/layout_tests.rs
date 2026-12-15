use super::*;
use crate::arms::Moving;
use walker::agreement::START;

/// Arms with every part off its rest: the blade drawn mid-swing, the rifle's shot under way, a holster begun.
fn busy() -> Arms {
    Arms {
        wanted: Some(Weapon::Rifle),
        last: Weapon::Blade,
        hand: Some(Weapon::Blade),
        moving: Some(Moving { weapon: Weapon::Blade, draw: false, ticks: 7 }),
        kept: Some(Click::Fire),
        blade: Blade { way: Way::Up, swinging: Some(12), rested: 3, swings: 9 },
        rifle: Rifle { action: Action::Firing, clock: 13, frame: 2, fed: 2, left: 1, spent: 5, asked: true },
        aim: Aim { holding: true, raised: 4, yaw: -2.5, pitch: 0.7 },
        did: Did::default(),
    }
}

#[test]
fn arms_controls_and_a_fighter_come_back_from_their_numbers_as_they_went() {
    for arms in [Arms::STOWED, busy()] {
        assert_eq!(Arms::from_floats(&arms.to_floats()), Some(arms));
        let fighter = Fighter { body: START, arms };
        assert_eq!(Fighter::from_floats(&fighter.to_floats()), Some(fighter));
    }
    for ask in Ask::ALL {
        let controls = ArmsControls {
            ask,
            swing: Button { pressed: true, held: false },
            fire: Button { pressed: false, held: true },
            aim: true,
            reload: false,
            pitch: -1.2,
        };
        assert_eq!(ArmsControls::from_floats(&controls.to_floats()), controls);
    }
}

#[test]
fn what_the_arms_did_is_written_and_never_read_back() {
    let did = Arms { did: Did { landed: true, shot: true, pulled: true }, ..busy() }.to_floats();
    assert_eq!([did[ARMS_LANDED], did[ARMS_SHOT], did[ARMS_PULLED]], [1.0; 3]);
    assert_eq!(Arms::from_floats(&did), Some(busy()));
}

#[test]
fn arms_with_a_number_no_part_of_them_can_be_are_refused() {
    let floats = busy().to_floats();
    for (at, number) in [
        (ARMS_WANTED, 3.0),
        (ARMS_LAST, 0.0),
        (ARMS_HAND, 1.5),
        (ARMS_MOVING, f64::NAN),
        (ARMS_MOVED, f64::from(Weapon::Blade.draw_ticks())),
        (ARMS_KEPT, 3.0),
        (ARMS_WAY, 3.0),
        (ARMS_SWUNG, f64::from(SWING_TICKS)),
        (ARMS_RESTED, f64::from(CHAIN_RESTS + 1)),
        (ARMS_SWINGS, -1.0),
        (ARMS_RIFLE, 3.0),
        (ARMS_CLOCK, f64::INFINITY),
        (ARMS_FRAME, f64::from(SHOT_FRAMES)),
        (ARMS_SPENT, f64::from(PLACEHOLDER_ROUNDS + 1)),
        (ARMS_FED, f64::from(PLACEHOLDER_ROUNDS + 1)),
        (ARMS_LEFT, 3.0),
        (ARMS_RAISED, f64::from(RAISE_TICKS + 1)),
        (ARMS_YAW, 4.0),
        (ARMS_YAW, -core::f64::consts::PI),
        (ARMS_YAW, f64::NAN),
        (ARMS_PITCH, 1.5),
        (ARMS_PITCH, f64::NEG_INFINITY),
    ] {
        let mut wrong = floats;
        wrong[at] = number;
        assert_eq!(Arms::from_floats(&wrong), None, "{number} at {at}");
    }
    let mut no_body = Fighter { body: START, arms: busy() }.to_floats();
    no_body[walker::layout::BODY_X] = f64::NAN;
    assert_eq!(Fighter::from_floats(&no_body), None);
}

#[test]
fn an_ask_that_is_no_asks_number_asks_nothing_and_a_flag_that_is_no_number_is_let_go() {
    for number in [7.0, 255.0, 256.0, -1.0, 1.5, f64::NAN] {
        let mut floats = [f64::NAN; ARMS_CONTROLS_FLOATS];
        (floats[ARMS_ASK], floats[ARMS_LOOK_PITCH]) = (number, 0.0);
        assert_eq!(ArmsControls::from_floats(&floats), ArmsControls::default(), "{number}");
    }
}

#[test]
fn each_number_is_exported_once_under_its_own_name_and_a_fighters_arms_follow_its_body() {
    let mut names: Vec<&str> = EXPORTED.iter().map(|(name, _)| *name).collect();
    names.sort_unstable();
    names.dedup();
    assert_eq!(names.len(), EXPORTED.len());
    assert_eq!((FIGHTER_ARMS, FIGHTER_FLOATS), (walker::layout::BODY_FLOATS, FIGHTER_ARMS + ARMS_FLOATS));
    assert_eq!(ARMS_PULLED + 1, ARMS_FLOATS);
}
