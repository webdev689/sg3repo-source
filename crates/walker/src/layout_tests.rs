use super::*;
use crate::body::{CROUCHED_EYE, Pose, standing};

const GOING_OVER: Body = Body {
    x: 1.5,
    y: -2.25,
    z: 0.4,
    vx: 0.0,
    vy: 0.0,
    vz: 0.0,
    facing: -0.75,
    mode: Mode::Mantle,
    crouched: false,
    settled: 3,
    over: Over { from: [1.5, -2.25, 0.4], to: [1.0, -3.0, 2.0], lip: 2.0, elapsed: 5, ticks: 20 },
};

#[test]
fn a_body_controls_and_a_block_come_back_from_their_numbers_as_they_went() {
    for body in [GOING_OVER, standing(-3.0, 7.5, 0.0, 1.0), Body { crouched: true, mode: Mode::Air, ..GOING_OVER }] {
        assert_eq!(Body::from_floats(&body.to_floats()), Some(body));
    }
    let controls = Controls { forward: -0.5, sideways: 1.0, yaw: 2.0, run: true, crouch: false, jump: true };
    assert_eq!(Controls::from_floats(&controls.to_floats()), controls);
    let block = Block { min_x: -1.0, min_y: -2.0, max_x: 3.0, max_y: 4.0, top: 1.5, bottom: 1.2 };
    assert_eq!(Block::from_floats(&block.to_floats()), Some(block));
}

#[test]
fn a_body_is_written_with_what_it_reads_as_its_pose_progress_speed_and_eye() {
    let floats = GOING_OVER.to_floats();
    assert_eq!(floats[BODY_POSE], f64::from(Pose::Mantling as u8));
    assert_eq!(floats[BODY_PROGRESS], 0.25);
    let crouched = Body { crouched: true, vx: 3.0, vy: -4.0, mode: Mode::Ground, settled: 6, ..GOING_OVER }.to_floats();
    assert_eq!((crouched[BODY_SPEED], crouched[BODY_EYE]), (5.0, CROUCHED_EYE));
    assert_eq!(crouched[BODY_POSE], f64::from(Pose::CrouchWalking as u8));
}

#[test]
fn what_a_body_reads_as_is_never_read_back() {
    let mut floats = GOING_OVER.to_floats();
    for at in [BODY_POSE, BODY_PROGRESS, BODY_SPEED, BODY_EYE] {
        floats[at] = f64::NAN;
    }
    assert_eq!(Body::from_floats(&floats), Some(GOING_OVER));
}

#[test]
fn a_body_with_a_number_that_is_not_finite_or_no_mode_or_count_it_can_be_is_refused() {
    let floats = GOING_OVER.to_floats();
    for (at, number) in [
        (BODY_X, f64::NAN),
        (BODY_VZ, f64::INFINITY),
        (BODY_TO_Y, f64::NEG_INFINITY),
        (BODY_LIP, f64::NAN),
        (BODY_MODE, 4.0),
        (BODY_MODE, 0.5),
        (BODY_MODE, f64::NAN),
        (BODY_SETTLED, -1.0),
        (BODY_SETTLED, 2.5),
        (BODY_ELAPSED, 4_294_967_296.0),
        (BODY_TICKS, f64::NAN),
    ] {
        let mut broken = floats;
        broken[at] = number;
        assert_eq!(Body::from_floats(&broken), None, "{at}: {number}");
    }
}

#[test]
fn a_flag_is_held_over_a_half_and_let_go_at_it_or_as_no_number() {
    for (number, held) in [(1.0, true), (0.500_000_000_000_000_1, true), (0.5, false), (0.0, false), (f64::NAN, false)]
    {
        let mut floats = Controls::default().to_floats();
        floats[CONTROLS_JUMP] = number;
        assert_eq!(Controls::from_floats(&floats).jump, held, "{number}");
    }
}

#[test]
fn a_block_not_finite_or_turned_inside_out_is_refused_and_a_flat_one_kept() {
    let block = Block { min_x: 0.0, min_y: 0.0, max_x: 1.0, max_y: 1.0, top: 1.0, bottom: 0.0 };
    for broken in [
        Block { min_x: f64::NAN, ..block },
        Block { top: f64::INFINITY, ..block },
        Block { min_x: 2.0, ..block },
        Block { max_y: -1.0, ..block },
        Block { bottom: 1.5, ..block },
    ] {
        assert_eq!(Block::from_floats(&broken.to_floats()), None, "{broken:?}");
    }
    let flat = Block { max_x: 0.0, bottom: 1.0, ..block };
    assert_eq!(Block::from_floats(&flat.to_floats()), Some(flat));
}

#[test]
fn every_number_is_exported_once_by_its_own_name_and_each_type_fills_its_count() {
    let names: Vec<&str> = EXPORTED.iter().map(|(name, _)| *name).collect();
    let mut unique = names.clone();
    unique.sort_unstable();
    unique.dedup();
    assert_eq!(unique.len(), names.len());
    for (prefix, floats) in [("BODY_", BODY_FLOATS), ("CONTROLS_", CONTROLS_FLOATS), ("BLOCK_", BLOCK_FLOATS)] {
        let mut indices: Vec<usize> = EXPORTED
            .iter()
            .filter(|(name, _)| name.starts_with(prefix) && !name.ends_with("_FLOATS"))
            .map(|(_, at)| *at)
            .collect();
        indices.sort_unstable();
        assert_eq!(indices, (0..floats).collect::<Vec<_>>(), "{prefix}");
    }
    assert!(EXPORTED.contains(&("STEP_FLOATS", BODY_FLOATS + CONTROLS_FLOATS)));
}
