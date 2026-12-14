use super::*;
use walker::Mode;
use walker::agreement::{COURSE, SCRIPT, START, controls_of, sweep};
use walker::layout::fingerprint;

/// A body and its controls laid out as the page writes them.
fn exchange(body: &Body, controls: &Controls) -> Vec<u8> {
    body.to_floats().iter().chain(&controls.to_floats()).flat_map(|number| number.to_le_bytes()).collect()
}

/// The body at the start of an exchange buffer.
fn body_in(bytes: &[u8]) -> [f64; BODY_FLOATS] {
    let (chunks, _) = bytes.as_chunks::<8>();
    std::array::from_fn(|at| f64::from_le_bytes(chunks[at]))
}

/// Blocks laid out as the page writes them.
fn course_bytes(blocks: &[Block]) -> Vec<u8> {
    blocks.iter().flat_map(Block::to_floats).flat_map(f64::to_le_bytes).collect()
}

const LEAP: Controls = Controls { forward: 1.0, sideways: 0.0, yaw: 0.0, run: false, crouch: false, jump: true };

#[test]
fn a_step_through_the_door_is_the_walker_crates_step_to_the_bit() {
    assert_eq!(course(&course_bytes(&COURSE)), Coursed::Set);
    let body = Body { vx: 3.0, vy: -4.5, ..walker::standing(1.5, -0.25, 0.0, 0.3) };
    let controls = Controls { forward: 0.9, sideways: -0.3, yaw: 2.0, run: true, crouch: false, jump: true };
    let mut bytes = exchange(&body, &controls);
    assert_eq!(step(&mut bytes), Stepped::Stepped);
    let expected = walker::step(&body, &controls, &COURSE).to_floats().map(f64::to_bits);
    assert_eq!(body_in(&bytes).map(f64::to_bits), expected);
}

#[test]
fn the_scripted_run_and_the_sweep_through_the_door_move_to_the_walkers_fingerprint() {
    assert_eq!(course(&course_bytes(&COURSE)), Coursed::Set);
    let mut bytes = exchange(&START, &Controls::default());
    let mut floats = Vec::new();
    for phase in &SCRIPT {
        for _ in 0..phase.0 {
            let body = Body::from_floats(&body_in(&bytes)).expect("a body");
            bytes = exchange(&body, &controls_of(phase));
            assert_eq!(step(&mut bytes), Stepped::Stepped);
            floats.extend(body_in(&bytes));
        }
    }
    for (body, controls) in sweep() {
        bytes = exchange(&body, &controls);
        assert_eq!(step(&mut bytes), Stepped::Stepped);
        floats.extend(body_in(&bytes));
    }
    assert_eq!(fingerprint(&floats), walker::agreement::fingerprint());
}

#[test]
fn a_body_steps_on_the_course_last_set_and_on_open_ground_before_any() {
    let crate_block = Block { min_x: -5.0, min_y: -4.0, max_x: 5.0, max_y: -1.0, top: 1.7, bottom: 0.0 };
    let near = walker::standing(0.0, -1.0 + 0.4, 0.0, 0.0);
    let mut bytes = exchange(&near, &LEAP);
    assert_eq!(step(&mut bytes), Stepped::Stepped);
    assert_eq!(body_in(&bytes)[walker::layout::BODY_MODE], f64::from(Mode::Air as u8));
    assert_eq!(course(&course_bytes(&[crate_block])), Coursed::Set);
    let mut bytes = exchange(&near, &LEAP);
    assert_eq!(step(&mut bytes), Stepped::Stepped);
    assert_eq!(body_in(&bytes)[walker::layout::BODY_MODE], f64::from(Mode::Mantle as u8));
    assert_eq!(course(&[]), Coursed::Set);
    let mut bytes = exchange(&near, &LEAP);
    assert_eq!(step(&mut bytes), Stepped::Stepped);
    assert_eq!(body_in(&bytes)[walker::layout::BODY_MODE], f64::from(Mode::Air as u8));
}

#[test]
fn a_course_not_a_whole_number_of_blocks_or_with_a_block_turned_inside_out_is_refused_and_the_last_kept() {
    let crate_block = Block { min_x: -5.0, min_y: -4.0, max_x: 5.0, max_y: -1.0, top: 1.7, bottom: 0.0 };
    assert_eq!(course(&course_bytes(&[crate_block])), Coursed::Set);
    let mut short = course_bytes(&[crate_block]);
    short.pop();
    assert_eq!(course(&short), Coursed::NotWhole);
    let inside_out = Block { min_x: 6.0, ..crate_block };
    assert_eq!(course(&course_bytes(&[crate_block, inside_out])), Coursed::NotABlock);
    let not_a_number = Block { top: f64::NAN, ..crate_block };
    assert_eq!(course(&course_bytes(&[not_a_number])), Coursed::NotABlock);
    let mut bytes = exchange(&walker::standing(0.0, -0.6, 0.0, 0.0), &LEAP);
    assert_eq!(step(&mut bytes), Stepped::Stepped);
    assert_eq!(body_in(&bytes)[walker::layout::BODY_MODE], f64::from(Mode::Mantle as u8), "the crate is kept");
}

#[test]
fn a_buffer_shorter_than_a_step_is_refused_and_left_as_it_was() {
    let mut bytes = exchange(&START, &LEAP);
    bytes.pop();
    let before = bytes.clone();
    assert_eq!(step(&mut bytes), Stepped::TooShort);
    assert_eq!(bytes, before);
}

#[test]
fn a_body_that_is_no_body_is_refused_and_left_as_it_was() {
    let mut floats = START.to_floats();
    floats[walker::layout::BODY_MODE] = 7.0;
    let mut bytes: Vec<u8> = floats.iter().chain(&LEAP.to_floats()).flat_map(|number| number.to_le_bytes()).collect();
    let before = bytes.clone();
    assert_eq!(step(&mut bytes), Stepped::NotABody);
    assert_eq!(bytes, before);
    let mut bytes = exchange(&Body { vx: f64::NAN, ..START }, &LEAP);
    let before = bytes.clone();
    assert_eq!(step(&mut bytes), Stepped::NotABody);
    assert_eq!(bytes, before);
}

#[test]
fn a_step_whose_next_body_would_not_be_finite_is_refused_and_left_as_it_was() {
    let edge = Body { x: f64::MAX, vx: f64::MAX, mode: Mode::Air, ..START };
    let mut bytes = exchange(&edge, &Controls::default());
    let before = bytes.clone();
    assert_eq!(step(&mut bytes), Stepped::Overflowed);
    assert_eq!(bytes, before);
}

#[test]
fn a_body_with_nothing_of_what_it_reads_as_is_filled_as_a_step_writes_it() {
    let over =
        Body { mode: Mode::Mantle, settled: 2, over: walker::Over { elapsed: 3, ticks: 12, ..START.over }, ..START };
    for body in [START, Body { vx: 3.0, vy: -4.0, crouched: true, ..START }, over] {
        let mut floats = body.to_floats();
        floats[walker::layout::BODY_POSE..].fill(0.0);
        let mut bytes: Vec<u8> = floats.iter().flat_map(|number| number.to_le_bytes()).collect();
        assert_eq!(fill(&mut bytes), Stepped::Stepped);
        assert_eq!(body_in(&bytes).map(f64::to_bits), body.to_floats().map(f64::to_bits), "{body:?}");
    }
    let mut short = vec![0; BODY_FLOATS * 8 - 1];
    assert_eq!(fill(&mut short), Stepped::TooShort);
    let mut floats = START.to_floats();
    floats[walker::layout::BODY_MODE] = 7.0;
    let mut bytes: Vec<u8> = floats.iter().flat_map(|number| number.to_le_bytes()).collect();
    let before = bytes.clone();
    assert_eq!(fill(&mut bytes), Stepped::NotABody);
    assert_eq!(bytes, before);
}

#[test]
fn the_layout_handed_over_is_the_walkers_layout_in_order() {
    let numbers: Vec<u32> = layout().as_chunks::<4>().0.iter().map(|chunk| u32::from_le_bytes(*chunk)).collect();
    let expected: Vec<u32> = EXPORTED.iter().map(|(_, value)| u32::try_from(*value).unwrap()).collect();
    assert_eq!(numbers, expected);
}
