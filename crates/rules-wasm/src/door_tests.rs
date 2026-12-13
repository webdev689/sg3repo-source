use super::*;
use rules::agreement::{SCRIPT, START, sweep};
use rules::layout::fingerprint;
use rules::probe::TOP_SPEED;

/// A probe and its controls laid out as the page writes them.
fn exchange(probe: &Probe, controls: &Controls) -> Vec<u8> {
    probe.to_floats().iter().chain(&controls.to_floats()).flat_map(|number| number.to_le_bytes()).collect()
}

/// The probe at the start of an exchange buffer.
fn probe_in(bytes: &[u8]) -> [u64; PROBE_FLOATS] {
    let (chunks, _) = bytes.as_chunks::<8>();
    std::array::from_fn(|at| u64::from_le_bytes(chunks[at]))
}

#[test]
fn a_step_through_the_door_is_the_rules_crates_step_to_the_bit() {
    let (probe, controls) = (Probe { x: 1.5, y: -0.25, vx: 3.0, vy: -4.5 }, Controls { x: -0.3, y: 0.9 });
    let mut bytes = exchange(&probe, &controls);
    assert_eq!(step(&mut bytes), Stepped::Stepped);
    assert_eq!(probe_in(&bytes), rules::step(&probe, &controls).to_floats().map(f64::to_bits));
}

#[test]
fn the_scripted_run_and_the_sweep_through_the_door_move_to_the_rules_fingerprint() {
    let mut bytes = exchange(&START, &Controls::default());
    let mut floats = Vec::new();
    for (ticks, x, y) in SCRIPT {
        for _ in 0..ticks {
            let probe = probe_in(&bytes).map(f64::from_bits);
            bytes = exchange(&Probe::from_floats(&probe).unwrap(), &Controls { x, y });
            assert_eq!(step(&mut bytes), Stepped::Stepped);
            floats.extend(probe_in(&bytes).map(f64::from_bits));
        }
    }
    for (probe, controls) in sweep() {
        bytes = exchange(&probe, &controls);
        assert_eq!(step(&mut bytes), Stepped::Stepped);
        floats.extend(probe_in(&bytes).map(f64::from_bits));
    }
    assert_eq!(fingerprint(&floats), rules::agreement::fingerprint());
}

#[test]
fn a_finite_probe_at_the_largest_speeds_steps_to_a_finite_one_at_the_top_speed() {
    for (vx, vy) in [(1e308, 0.0), (-f64::MAX, f64::MAX), (1e200, -1e200), (0.0, 2e154)] {
        let mut bytes = exchange(&Probe { vx, vy, ..START }, &Controls { x: 1.0, y: 0.0 });
        assert_eq!(step(&mut bytes), Stepped::Stepped);
        let next = Probe::from_floats(&probe_in(&bytes).map(f64::from_bits)).expect("finite");
        let speed = (next.vx * next.vx + next.vy * next.vy).sqrt();
        assert!((speed - TOP_SPEED).abs() < 1e-12, "{vx}, {vy}: {next:?}");
    }
}

#[test]
fn a_buffer_shorter_than_a_step_is_refused_and_left_as_it_was() {
    let mut bytes = exchange(&START, &Controls { x: 1.0, y: 0.0 });
    bytes.pop();
    let before = bytes.clone();
    assert_eq!(step(&mut bytes), Stepped::TooShort);
    assert_eq!(bytes, before);
}

#[test]
fn a_probe_that_is_not_finite_is_refused_and_left_as_it_was() {
    let mut bytes = exchange(&Probe { vx: f64::NAN, ..START }, &Controls { x: 1.0, y: 0.0 });
    let before = bytes.clone();
    assert_eq!(step(&mut bytes), Stepped::NotFinite);
    assert_eq!(bytes, before);
}

#[test]
fn the_layout_handed_over_is_the_rules_layout_in_order() {
    let numbers: Vec<u32> = layout().as_chunks::<4>().0.iter().map(|chunk| u32::from_le_bytes(*chunk)).collect();
    let expected: Vec<u32> = EXPORTED.iter().map(|(_, value)| u32::try_from(*value).unwrap()).collect();
    assert_eq!(numbers, expected);
}
