use super::*;
use flight::agreement::{SCRIPT, sweep};
use flight::layout::{CRAFT_NEXT_GUN, CRAFT_QX, fingerprint};
use flight::start;

/// A world and its controls laid out as the page writes them.
fn exchange(world: &World, controls: &Controls) -> Vec<u8> {
    world.to_floats().iter().chain(&controls.to_floats()).flat_map(|number| number.to_le_bytes()).collect()
}

/// The world at the start of an exchange buffer.
fn world_in(bytes: &[u8]) -> [f64; WORLD_FLOATS] {
    let (chunks, _) = bytes.as_chunks::<8>();
    std::array::from_fn(|at| f64::from_le_bytes(chunks[at]))
}

/// Floats laid out as the page writes them, with controls after them.
fn written(world: &[f64], controls: &Controls) -> Vec<u8> {
    world.iter().chain(&controls.to_floats()).flat_map(|number| number.to_le_bytes()).collect()
}

const FIRING: Controls = Controls {
    forward: 0.8,
    strafe: -0.3,
    lift: 0.2,
    yaw: 0.5,
    pitch: -0.4,
    roll: 1.0,
    boost: true,
    gear: false,
    blaster: true,
    missile: true,
    phaser: true,
};

#[test]
fn a_step_through_the_door_is_the_flight_crates_step_to_the_bit() {
    let mut world = start();
    world.craft.velocity = [3.0, 20.0, -1.5];
    let mut bytes = exchange(&world, &FIRING);
    assert_eq!(step(&mut bytes), Stepped::Stepped);
    let expected = flight::step(&world, &FIRING).to_floats().map(f64::to_bits);
    assert_eq!(world_in(&bytes).map(f64::to_bits), expected);
}

#[test]
fn the_scripted_flight_and_the_sweep_through_the_door_move_to_the_flights_fingerprint() {
    let mut bytes = exchange(&start(), &Controls::default());
    let mut floats = Vec::new();
    for (ticks, controls) in &SCRIPT {
        for _ in 0..*ticks {
            bytes = written(&world_in(&bytes), controls);
            assert_eq!(step(&mut bytes), Stepped::Stepped);
            floats.extend(world_in(&bytes));
        }
    }
    for (world, controls) in sweep() {
        bytes = exchange(&world, &controls);
        assert_eq!(step(&mut bytes), Stepped::Stepped);
        floats.extend(world_in(&bytes));
    }
    assert_eq!(fingerprint(&floats), flight::agreement::fingerprint());
}

#[test]
fn a_buffer_shorter_than_a_step_is_refused_and_left_as_it_was() {
    let mut bytes = exchange(&start(), &FIRING);
    bytes.pop();
    let before = bytes.clone();
    assert_eq!(step(&mut bytes), Stepped::TooShort);
    assert_eq!(bytes, before);
}

#[test]
fn a_world_that_is_no_world_is_refused_and_left_as_it_was() {
    for (at, number) in [(CRAFT_NEXT_GUN, 7.0), (CRAFT_QX, 0.5), (CRAFT_QX, f64::NAN)] {
        let mut floats = start().to_floats();
        floats[at] = number;
        let mut bytes = written(&floats, &FIRING);
        let before = bytes.clone();
        assert_eq!(step(&mut bytes), Stepped::NotAWorld, "{at}: {number}");
        assert_eq!(bytes, before);
    }
}

#[test]
fn a_step_whose_next_world_would_not_be_finite_is_refused_and_left_as_it_was() {
    let mut edge = start();
    (edge.craft.place, edge.craft.velocity) = ([f64::MAX, 0.0, 0.0], [f64::MAX, 0.0, 0.0]);
    let mut bytes = exchange(&edge, &Controls::default());
    let before = bytes.clone();
    assert_eq!(step(&mut bytes), Stepped::Overflowed);
    assert_eq!(bytes, before);
}

#[test]
fn the_layout_handed_over_is_the_flights_layout_in_order() {
    let numbers: Vec<u32> = layout().as_chunks::<4>().0.iter().map(|chunk| u32::from_le_bytes(*chunk)).collect();
    let expected: Vec<u32> = EXPORTED.iter().map(|(_, value)| u32::try_from(*value).unwrap()).collect();
    assert_eq!(numbers, expected);
}
