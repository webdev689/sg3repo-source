use super::*;
use combat::Weapon;
use combat::arms::Ask;
use combat::layout::{ARMS_LANDED, ARMS_MOVING, ARMS_PULLED, FIGHTER_ARMS};
use walker::agreement::{COURSE, SCRIPT, START, controls_of, sweep};
use walker::layout::{BODY_FLOATS, BODY_MODE, BODY_POSE, fingerprint};
use walker::{Body, Mode};

/// A fighter and its controls laid out as the page writes them.
fn exchange(fighter: &Fighter, controls: &Controls) -> Vec<u8> {
    let floats = fighter.to_floats().into_iter().chain(controls.walker.to_floats()).chain(controls.arms.to_floats());
    floats.flat_map(f64::to_le_bytes).collect()
}

/// The fighter at the start of an exchange buffer.
fn fighter_in(bytes: &[u8]) -> [f64; FIGHTER_FLOATS] {
    let (chunks, _) = bytes.as_chunks::<8>();
    std::array::from_fn(|at| f64::from_le_bytes(chunks[at]))
}

/// Blocks laid out as the page writes them.
fn course_bytes(blocks: &[Block]) -> Vec<u8> {
    blocks.iter().flat_map(Block::to_floats).flat_map(f64::to_le_bytes).collect()
}

/// The walker's controls `walker`, the arms holding nothing.
fn walking(walker: walker::Controls) -> Controls {
    Controls { walker, arms: ArmsControls::default() }
}

const LEAP: walker::Controls =
    walker::Controls { forward: 1.0, sideways: 0.0, yaw: 0.0, run: false, crouch: false, jump: true };

#[test]
fn a_step_through_the_door_is_the_combat_crates_step_to_the_bit() {
    assert_eq!(course(&course_bytes(&COURSE)), Coursed::Set);
    let body = Body { vx: 3.0, vy: -4.5, ..walker::standing(1.5, -0.25, 0.0, 0.3) };
    let fighter = Fighter::standing(body);
    let walker = walker::Controls { forward: 0.9, sideways: -0.3, yaw: 2.0, run: true, crouch: false, jump: true };
    let controls = Controls { walker, arms: ArmsControls { ask: Ask::Key(Weapon::Rifle), ..ArmsControls::default() } };
    let mut bytes = exchange(&fighter, &controls);
    assert_eq!(step(&mut bytes), Stepped::Stepped);
    let expected = combat::step(&fighter, &controls, &COURSE).to_floats().map(f64::to_bits);
    assert_eq!(fighter_in(&bytes).map(f64::to_bits), expected);
    assert_eq!(fighter_in(&bytes)[FIGHTER_ARMS + ARMS_MOVING], f64::from(Weapon::Rifle as u8));
}

#[test]
fn combats_scripted_run_through_the_door_moves_to_its_fingerprint() {
    assert_eq!(course(&[]), Coursed::Set);
    let mut bytes = exchange(&combat::agreement::START, &Controls::default());
    let mut floats = Vec::new();
    for (ticks, controls) in &combat::agreement::SCRIPT {
        for _ in 0..*ticks {
            let fighter = Fighter::from_floats(&fighter_in(&bytes)).expect("a fighter");
            bytes = exchange(&fighter, controls);
            assert_eq!(step(&mut bytes), Stepped::Stepped);
            floats.extend(fighter_in(&bytes));
        }
    }
    assert_eq!(fingerprint(&floats), combat::agreement::fingerprint());
}

#[test]
fn the_walkers_scripted_run_and_sweep_through_the_door_move_to_the_walkers_fingerprint() {
    assert_eq!(course(&course_bytes(&COURSE)), Coursed::Set);
    let body_of = |bytes: &[u8]| -> [f64; BODY_FLOATS] { std::array::from_fn(|at| fighter_in(bytes)[at]) };
    let mut bytes = exchange(&Fighter::standing(START), &Controls::default());
    let mut floats = Vec::new();
    for phase in &SCRIPT {
        for _ in 0..phase.0 {
            let fighter = Fighter::from_floats(&fighter_in(&bytes)).expect("a fighter");
            bytes = exchange(&fighter, &walking(controls_of(phase)));
            assert_eq!(step(&mut bytes), Stepped::Stepped);
            floats.extend(body_of(&bytes));
        }
    }
    for (body, controls) in sweep() {
        bytes = exchange(&Fighter::standing(body), &walking(controls));
        assert_eq!(step(&mut bytes), Stepped::Stepped);
        floats.extend(body_of(&bytes));
    }
    assert_eq!(fingerprint(&floats), walker::agreement::fingerprint());
}

#[test]
fn a_fighter_steps_on_the_course_last_set_and_on_open_ground_before_any() {
    let crate_block = Block { min_x: -5.0, min_y: -4.0, max_x: 5.0, max_y: -1.0, top: 1.7, bottom: 0.0 };
    let near = Fighter::standing(walker::standing(0.0, -1.0 + 0.4, 0.0, 0.0));
    let mode_after = |near: &Fighter| {
        let mut bytes = exchange(near, &walking(LEAP));
        assert_eq!(step(&mut bytes), Stepped::Stepped);
        fighter_in(&bytes)[BODY_MODE]
    };
    assert_eq!(course(&[]), Coursed::Set);
    assert_eq!(mode_after(&near), f64::from(Mode::Air as u8));
    assert_eq!(course(&course_bytes(&[crate_block])), Coursed::Set);
    assert_eq!(mode_after(&near), f64::from(Mode::Mantle as u8));
    let mut short = course_bytes(&[crate_block]);
    short.pop();
    assert_eq!(course(&short), Coursed::NotWhole);
    let inside_out = Block { min_x: 6.0, ..crate_block };
    assert_eq!(course(&course_bytes(&[crate_block, inside_out])), Coursed::NotABlock);
    let not_a_number = Block { top: f64::NAN, ..crate_block };
    assert_eq!(course(&course_bytes(&[not_a_number])), Coursed::NotABlock);
    assert_eq!(mode_after(&near), f64::from(Mode::Mantle as u8), "the crate is kept");
    assert_eq!(course(&[]), Coursed::Set);
    assert_eq!(mode_after(&near), f64::from(Mode::Air as u8));
}

#[test]
fn a_buffer_shorter_than_a_step_or_a_fighter_that_is_no_fighter_is_refused_and_left_as_it_was() {
    let fighter = Fighter::standing(START);
    let mut bytes = exchange(&fighter, &walking(LEAP));
    bytes.pop();
    let before = bytes.clone();
    assert_eq!(step(&mut bytes), Stepped::TooShort);
    assert_eq!(bytes, before);
    for (at, number) in [(BODY_MODE, 7.0), (0, f64::NAN), (FIGHTER_ARMS + ARMS_MOVING, 3.0)] {
        let mut floats = fighter.to_floats();
        floats[at] = number;
        let wrong = floats.into_iter().chain([0.0; CONTROLS_FLOATS + ARMS_CONTROLS_FLOATS]);
        let mut bytes: Vec<u8> = wrong.flat_map(f64::to_le_bytes).collect();
        let before = bytes.clone();
        assert_eq!(step(&mut bytes), Stepped::NotAFighter, "{number} at {at}");
        assert_eq!(bytes, before);
    }
}

#[test]
fn a_step_whose_next_body_would_not_be_finite_keeps_the_body_as_the_room_does_and_steps_the_arms() {
    let edge = Fighter::standing(Body { x: f64::MAX, vx: f64::MAX, mode: Mode::Air, ..START });
    let controls =
        Controls { walker: LEAP, arms: ArmsControls { ask: Ask::Key(Weapon::Blade), ..ArmsControls::default() } };
    let mut bytes = exchange(&edge, &controls);
    assert_eq!(step(&mut bytes), Stepped::Stepped);
    let after = fighter_in(&bytes);
    assert_eq!(after[..BODY_POSE], edge.to_floats()[..BODY_POSE]);
    assert_eq!(after[FIGHTER_ARMS + ARMS_MOVING], f64::from(Weapon::Blade as u8));
}

#[test]
fn a_fighter_with_nothing_of_what_it_reads_as_or_did_is_filled_as_a_step_writes_it() {
    let over =
        Body { mode: Mode::Mantle, settled: 2, over: walker::Over { elapsed: 3, ticks: 12, ..START.over }, ..START };
    let drawn = ArmsControls { ask: Ask::Key(Weapon::Rifle), ..ArmsControls::default() };
    let drawing = combat::step(&Fighter::standing(START), &Controls { walker: LEAP, arms: drawn }, &[]);
    for fighter in [Fighter::standing(START), Fighter::standing(over), drawing] {
        let mut floats = fighter.to_floats();
        floats[BODY_POSE..BODY_FLOATS].fill(0.0);
        floats[FIGHTER_ARMS + ARMS_LANDED..=FIGHTER_ARMS + ARMS_PULLED].fill(1.0);
        let mut bytes: Vec<u8> = floats.iter().flat_map(|number| number.to_le_bytes()).collect();
        assert_eq!(fill(&mut bytes), Stepped::Stepped);
        assert_eq!(fighter_in(&bytes).map(f64::to_bits), fighter.to_floats().map(f64::to_bits), "{fighter:?}");
    }
    let mut short = vec![0; FIGHTER_FLOATS * 8 - 1];
    assert_eq!(fill(&mut short), Stepped::TooShort);
}

#[test]
fn the_layout_handed_over_is_the_walkers_then_combats_in_order() {
    let numbers: Vec<u32> = layout().as_chunks::<4>().0.iter().map(|chunk| u32::from_le_bytes(*chunk)).collect();
    let exported = walker::layout::EXPORTED.iter().chain(&combat::layout::EXPORTED);
    let expected: Vec<u32> = exported.map(|(_, value)| u32::try_from(*value).unwrap()).collect();
    assert_eq!(numbers, expected);
}
