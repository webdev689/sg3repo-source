//! Field recovery without any mission steps, map coordinates or checkpoint state.
use rules::TICK_HZ;
use rules::recovery::{Event, Helper, LIFT_TICKS, LOWER_TICKS, REACH, REVIVE_TICKS, Recovery, State, Treatment};

const HOLD: Helper<u8> = Helper { id: 1, distance: REACH, holding: true };
const CARRIER: Helper<u8> = Helper { holding: false, ..HOLD };

fn advance(target: &mut Recovery<u8>, actor: Helper<u8>, charges: &mut u32, ticks: u32) {
    for _ in 0..ticks {
        assert_eq!(target.tick(Some(actor), Treatment::Shared(charges)), None);
    }
}

#[test]
fn revive_in_place_spends_once_on_the_final_held_tick() {
    let mut target = Recovery::down();
    let mut charges = 2;
    advance(&mut target, HOLD, &mut charges, 3 * TICK_HZ - 1);
    assert_eq!(target.state(), State::Revive);
    assert_eq!(charges, 2);
    assert_eq!(target.tick(Some(HOLD), Treatment::Shared(&mut charges)), Some(Event::Revived));
    assert_eq!(target.state(), State::Recovered);
    assert_eq!(target.helper(), None);
    assert!(!target.lift(1, REACH));
    advance(&mut target, HOLD, &mut charges, REVIVE_TICKS);
    assert_eq!(charges, 1);
}

#[test]
fn a_hold_cannot_survive_release_distance_or_a_change_of_helper() {
    let mut target = Recovery::down();
    let mut charges = 1;
    for interrupt in [Some(CARRIER), Some(Helper { distance: REACH + 0.001, ..HOLD }), None] {
        advance(&mut target, HOLD, &mut charges, REVIVE_TICKS - 1);
        assert_eq!(target.tick(interrupt, Treatment::Shared(&mut charges)), None);
        assert_eq!(target.state(), State::Down);
        assert_eq!(target.helper(), None);
    }
    advance(&mut target, HOLD, &mut charges, REVIVE_TICKS - 1);
    let second = Helper { id: 2, ..HOLD };
    advance(&mut target, second, &mut charges, 1);
    assert_eq!(target.helper(), Some(2));
    assert_eq!(target.ticks(), 1);
    assert_eq!(charges, 1);
}

#[test]
fn simultaneous_holds_cannot_both_spend_the_last_charge() {
    let mut first = Recovery::down();
    let mut second = Recovery::down();
    let other = Helper { id: 2, ..HOLD };
    let mut charges = 1;
    for _ in 1..REVIVE_TICKS {
        advance(&mut first, HOLD, &mut charges, 1);
        advance(&mut second, other, &mut charges, 1);
    }
    assert_eq!(first.tick(Some(HOLD), Treatment::Shared(&mut charges)), Some(Event::Revived));
    assert_eq!(second.tick(Some(other), Treatment::Shared(&mut charges)), None);
    assert_eq!(charges, 0);
    assert_eq!(second.state(), State::Down);
    assert_eq!(second.helper(), None);
}

fn carry(charges: &mut u32) -> Recovery<u8> {
    let mut target = Recovery::down();
    assert!(!target.lift(1, REACH + 0.001));
    assert!(target.lift(1, REACH));
    assert!(!target.lift(2, REACH));
    advance(&mut target, CARRIER, charges, LIFT_TICKS - 1);
    assert!(!target.lower(1));
    assert_eq!(target.tick(Some(CARRIER), Treatment::Shared(charges)), Some(Event::Lifted));
    advance(&mut target, CARRIER, charges, 5 * TICK_HZ);
    assert_eq!(target.state(), State::Carry);
    assert!(!target.lower(2));
    target
}

#[test]
fn carrying_is_free_even_in_last_stand_but_getting_back_up_requires_a_charge() {
    for allowance in [0, 1] {
        let mut charges = allowance;
        let mut target = carry(&mut charges);
        assert!(target.lower(1));
        advance(&mut target, CARRIER, &mut charges, LOWER_TICKS - 1);
        assert_eq!(target.tick(Some(CARRIER), Treatment::Shared(&mut charges)), Some(Event::SetDown));
        assert_eq!(target.state(), State::Down);
        assert_eq!(charges, allowance);
        advance(&mut target, HOLD, &mut charges, REVIVE_TICKS - 1);
        let result = target.tick(Some(HOLD), Treatment::Shared(&mut charges));
        assert_eq!(result, (allowance > 0).then_some(Event::Revived));
        assert_eq!(target.state(), if allowance > 0 { State::Recovered } else { State::Down });
        assert_eq!(charges, 0);
    }
}

#[test]
fn losing_the_carrier_leaves_the_teammate_available_for_another_helper() {
    let mut charges = 1;
    let mut target = carry(&mut charges);
    assert_eq!(target.tick(None, Treatment::Shared(&mut charges)), Some(Event::Dropped));
    assert_eq!(target.state(), State::Down);
    assert_eq!(target.helper(), None);
    assert!(target.lift(2, REACH));
    assert_eq!(charges, 1);
}

#[test]
fn scripted_attempt_completes_the_same_hold_without_reviving() {
    let mut target = Recovery::down();
    for _ in 1..REVIVE_TICKS {
        assert_eq!(target.tick(Some(HOLD), Treatment::AttemptOnly), None);
    }
    assert_eq!(target.tick(Some(HOLD), Treatment::AttemptOnly), Some(Event::Attempted));
    assert_eq!(target.state(), State::Down);
    assert_eq!(target.helper(), None);
}
