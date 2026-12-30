use super::{Action, Bounds, Field, Kind, Part, SOUND};
use crate::json::{Value, parse};
use crate::maths::Random;
use alloc::sync::Arc;

const FORWARD: [f64; 3] = [0., 0., -1.];
const DOWN: [f64; 3] = [0., -1., 0.];

#[test]
fn a_rotated_bay_on_high_ground_stops_rounds_and_bodies_on_the_same_face() {
    let mut field = Field::default();
    // The width axis in world XZ is (0.6, -0.8), the outward normal (0.8, 0.6).
    let yaw = libm::atan2(4., 3.);
    let at = |along: f64, up: f64, out: f64| [103. + 0.6 * along + 0.8 * out, 47. + up, -98. - 0.8 * along + 0.6 * out];
    assert!(field.register(at(0., 3., 0.), [9., 6., 2.], yaw, Kind::Bay));
    let origin = at(3., 1.65, 11.);
    let inward = [-0.8, 0., -0.6];
    assert!(field.nearest(origin, inward, 9.99).is_none());
    let (id, range) = field.nearest(origin, inward, 11.).unwrap();
    assert_eq!(id, 0);
    assert!((range - 10.).abs() < 1e-8);
    assert!(field.nearest(at(4.51, 1.65, 11.), inward, 15.).is_none());
    assert!(field.nearest(at(3., 6.01, 11.), inward, 15.).is_none());
    assert!(field.nearest(at(3., -0.01, 11.), inward, 15.).is_none());
    let feet = at(3., 0., 1.22);
    assert!(field.blocked(feet, 0.35, 1.8));
    assert!(!field.blocked(at(3., 0., 1.36), 0.35, 1.8));
    for step in 1_u8..=4 {
        assert!(field.fire(origin, inward, 11., Action::Shot, f64::from(step), false));
        let state = field.parts[0].state;
        assert_eq!(state.hp, 4 - step);
        assert!((state.scar - 1.65).abs() < 1e-8);
        assert_eq!([state.dx, state.dz], [-0.8, -0.6]);
        assert_eq!(field.nearest(origin, inward, 11.).is_some(), step < 4);
        assert_eq!(field.blocked(feet, 0.35, 1.8), step < 4);
    }
    assert!(!field.fire(origin, inward, 11., Action::Shot, 5., false));
}

#[test]
fn gate_clearance_excludes_touching_feet_and_heads_and_clips_a_rounded_shoulder() {
    let mut field = Field::default();
    assert!(field.register([0., 12., 10.], [12., 4., 6.], 0., Kind::Shell));
    assert!(!field.blocked([0., 8., 10.], 0.3, 2.));
    assert!(field.blocked([0., 8.01, 10.], 0.3, 2.));
    assert!(field.blocked([0., 13.99, 10.], 0.3, 2.));
    assert!(!field.blocked([0., 14., 10.], 0.3, 2.));
    assert!(!field.blocked([6.4, 11., 13.4], 0.5, 2.));
    assert!(field.blocked([6.3, 11., 13.3], 0.5, 2.));
    assert_eq!(field.nearest([0., 17., 10.], DOWN, 9.), Some((0, 3.)));
    assert_eq!(field.nearest([0., 2., 10.], [0., 1., 0.], 9.), Some((0, 8.)));
}

#[test]
fn ram_opens_only_the_first_bay_and_pavement_or_a_shell_can_stop_the_ray() {
    let mut field = Field::default();
    let from = [0., 2., 10.];
    for (x, z, kind) in [(0., -3., Kind::Bay), (0., 0., Kind::Shell), (0., 4., Kind::Bay), (4., 4., Kind::Bay)] {
        assert!(field.register([x, 2., z], [4., 4., 1.], 0., kind));
    }
    assert!(!field.fire(from, FORWARD, 5.49, Action::Ram, 1., false));
    assert!(field.blocked([0., 0., 4.], 0.4, 2.));
    assert_eq!(field.nearest(from, FORWARD, 16.), Some((2, 5.5)));
    assert!(field.fire(from, FORWARD, 16., Action::Ram, 2., true));
    assert!(!field.blocked([0., 0., 4.], 0.4, 2.));
    assert!(field.blocked([4., 0., 4.], 0.4, 2.));
    assert_eq!(field.nearest(from, FORWARD, 16.), Some((1, 9.5)));
    let snapshot = field.state();
    for action in [Action::Shot, Action::Blast, Action::Ram] {
        assert!(!field.fire(from, FORWARD, 16., action, 3., true));
    }
    assert_eq!(snapshot, field.state());
    assert_eq!(field.parts[0].state, SOUND);
    assert!(field.pits.is_empty());
}

#[test]
fn second_bearing_failure_drops_its_own_row_without_retiming_old_debris() {
    let mut field = Field::default();
    for z in [10., -10.] {
        for x in [0., 2., 4., 6.] {
            assert!(field.register([x, 1., z], [1., 2., 0.6], 0., Kind::Rail));
        }
    }
    assert!(field.fire([0., 1., 14.], FORWARD, 8., Action::Ram, 1., false));
    assert!(field.blocked([2., 0., 10.], 0.4, 2.));
    assert!(field.fire([6., 1., 14.], FORWARD, 8., Action::Ram, 2., false));
    for x in [0., 2., 4., 6.] {
        assert!(!field.blocked([x, 0., 10.], 0.4, 2.));
        assert!(field.blocked([x, 0., -10.], 0.4, 2.));
    }
    assert!(field.fire([0., 1., -6.], FORWARD, 8., Action::Shot, 9., false));
    assert_eq!(field.parts[0].state.at, 1.);
    assert_eq!(field.parts[1].state.at, 2.);
    assert_eq!(field.parts[2].state.at, 2.);
    assert_eq!(field.parts[4].state.hp, 3);
}

#[test]
fn blast_uses_the_cover_at_impact_even_when_a_nearer_panel_is_also_destroyed() {
    let mut field = Field::default();
    for (x, z, kind) in [
        (0., 1.5, Kind::Bay),
        (0., 2.8, Kind::Bay),
        (1.5, 0., Kind::Shell),
        (2.8, 0., Kind::Bay),
        (-4., 0., Kind::Bay),
        (0., -5., Kind::Bay),
    ] {
        assert!(field.register([x, 0.5, z], [0.5, 1., 0.5], 0., kind));
    }
    assert!(field.fire([0., 8., 0.], DOWN, 8., Action::Blast, 1., true));
    let hp = |region: &Field| core::array::from_fn::<_, 6, _>(|i| region.parts[i].state.hp);
    assert_eq!(hp(&field), [0, 4, 4, 4, 2, 4]);
    assert!(field.fire([0., 8., 0.], DOWN, 8., Action::Blast, 2., true));
    assert_eq!(hp(&field), [0, 0, 4, 4, 0, 4]);
    assert_eq!(field.pits.len(), 1);
}

#[test]
fn only_ground_blasts_excavate_and_repeated_cuts_respect_the_depth_and_count_caps() {
    let mut field = Field::default();
    let hit = [54., 112., -310.];
    for (action, soil) in [(Action::Blast, false), (Action::Ram, true), (Action::Shot, true)] {
        assert!(!field.fire(hit, DOWN, 10., action, 1., soil));
    }
    assert!(field.pits.is_empty());
    for i in 0..12 {
        assert!(field.fire([54. + f64::from(i) * 0.02, 112., -310.], DOWN, 10., Action::Blast, f64::from(i), true));
    }
    assert_eq!(field.pits.len(), 1);
    for i in 1..30 {
        assert!(field.fire([54. + f64::from(i) * 8., 112., -310.], DOWN, 10., Action::Blast, 12. + f64::from(i), true));
    }
    assert_eq!(field.pits.len(), 24);
    assert_eq!(field.pits[0].x, 54.);
    assert!(field.pits.iter().all(|pit| pit.depth == 0.36 && (pit.radius - 2.6).abs() < 1e-8 && pit.z == -310.));
}

#[test]
fn resetting_and_replaying_a_region_rebuilds_the_same_sparse_snapshot() {
    let mut field = Field::default();
    let replay = |field: &mut Field| {
        for x in [0., 8.] {
            assert!(field.register([x, 2., 0.], [6., 4., 1.], 0., Kind::Bay));
        }
        assert!(field.fire([8., 2., 5.], FORWARD, 9., Action::Shot, 3.25, false));
        assert!(field.fire([23., 10., 2.], DOWN, 10., Action::Blast, 4.75, true));
        field.state()
    };
    let saved = replay(&mut field);
    let message = parse(&saved).unwrap();
    let Some(Value::Array(parts)) = message.get("parts") else { panic!("missing sparse panel state") };
    assert_eq!(parts.len(), 1);
    for (key, value) in [("id", 1.), ("hp", 3.), ("at", 3.25), ("dx", 0.), ("dz", -1.), ("scar", 2.)] {
        assert_eq!(parts[0].get(key).and_then(Value::number), Some(value));
    }
    field = Field::default();
    assert!(!field.blocked([8., 0., 0.], 0.4, 1.8));
    assert_eq!(field.state(), r#"{"parts":[],"craters":[]}"#);
    assert_eq!(replay(&mut field), saved);
}

#[test]
fn malformed_geometry_or_rays_never_consume_a_slot_or_change_damage() {
    let mut field = Field::default();
    assert!(!field.register([f64::NAN, 2., 0.], [2., 4., 1.], 0., Kind::Bay));
    assert!(!field.register([0., 2., 0.], [2., 0., 1.], 0., Kind::Bay));
    assert!(!field.register([0., 2., 0.], [2., 4., 1.], f64::INFINITY, Kind::Bay));
    assert!(field.register([0., 2., 0.], [2., 4., 1.], 0., Kind::Bay));
    let before = field.state();
    for (dir, limit, at) in [([0., 0., -2.], 8., 1.), (FORWARD, 0., 1.), (FORWARD, 8., f64::NAN)] {
        assert!(!field.fire([0., 2., 6.], dir, limit, Action::Blast, at, true));
    }
    assert_eq!(field.nearest([0., 2., 6.], FORWARD, 8.), Some((0, 5.5)));
    assert_eq!(field.state(), before);
}

#[test]
fn a_close_packed_apron_rail_only_loses_its_centre_after_both_posts_give_way() {
    let mut field = Field::default();
    // Use the dimensions and spacing of the city approach rails.
    for (x, height) in [(-1.44, 1.8), (-0.48, 1.2), (0.48, 1.2), (1.44, 1.8)] {
        assert!(field.register([x, height * 0.5, 61.], [0.96, height, 0.68], 0., Kind::Rail));
    }
    for (i, x) in [-1.44, 1.44].into_iter().enumerate() {
        for step in 1..=4 {
            // Shoot over the low panels to isolate loss of support from blast pressure.
            let at = f64::from(step) + if i == 0 { 0. } else { 4. };
            assert!(field.fire([x, 1.61, 66.], FORWARD, 8., Action::Shot, at, false));
            for middle in [-0.48, 0.48] {
                let standing = i == 0 || step < 4;
                assert_eq!(field.nearest([middle, 1., 66.], FORWARD, 8.).is_some(), standing);
                assert_eq!(field.blocked([middle, 0., 61.], 0.35, 1.8), standing);
            }
        }
    }
    assert_eq!(field.parts[1].state.at, 8.);
    assert_eq!(field.parts[2].state.at, 8.);
}

#[test]
fn a_front_blast_reaches_both_bearings_of_a_flush_row_but_not_the_row_behind_it() {
    let mut field = Field::default();
    for z in [1., -1.] {
        for (x, height) in [(-1.44, 1.8), (-0.48, 1.2), (0.48, 1.2), (1.44, 1.8)] {
            assert!(field.register([x, height * 0.5, z], [0.96, height, 0.68], 0., Kind::Rail));
        }
    }
    assert!(field.fire([0.04, 0.85, 6.], FORWARD, 8., Action::Blast, 1., false));
    assert!(field.parts[..4].iter().all(|part| part.state.hp == 0));
    assert!(field.parts[4..].iter().all(|part| part.state.hp == 4));
}

#[test]
fn a_part_left_out_for_being_far_off_is_never_one_that_is_met() {
    let mut random = Random { state: 41 };
    // Out past a part's corner, as far from its centre as this.
    let past = |part: &Part, far: f64| {
        let (Bounds { wx, wz, .. }, [cos, sin], most) = (part.bounds, part.axis, far / part.reach());
        [part.centre[0] + (wx * cos + wz * sin) * most, part.centre[2] + (wz * cos - wx * sin) * most]
    };
    let (mut met, mut stopped) = (0, 0);
    for _ in 0..80 {
        let mut about = |wide: f64| (random.draw() - 0.5) * wide;
        let mut field = Field::default();
        for n in 0..12 {
            let size = [5. + about(9.), 4., 5. + about(9.)];
            // Half of them have a corner straight out from the centre, where their reach is used up.
            let yaw = if n % 2 == 0 { libm::atan2(size[2], size[0]) } else { about(7.) };
            assert!(field.register([about(60.), 2., about(60.)], size, yaw, Kind::Shell));
        }
        for n in 0..240 {
            let (pad, part) = (1. + about(2.), field.parts[n % 12]);
            let [x, z] =
                if n % 4 < 2 { past(&part, part.reach() + pad + about(0.03)) } else { [about(70.), about(70.)] };
            let over: Vec<usize> = (0..12).filter(|&id| field.parts[id].over(x, z, pad)).collect();
            assert_eq!(field.near(x, z, pad).into_iter().map(|(id, _)| id).collect::<Vec<_>>(), over);
            assert!(
                field.parts.iter().all(|part| field.around(x, z, pad).any(|one| one == *part) == part.over(x, z, pad))
            );
            assert_eq!(field.blocked([x, 0., z], pad, 1.8), !over.is_empty());
            // Off along it, or anywhere.
            let to = if n % 8 < 4 { [x + about(0.02), z + about(30.)] } else { [about(70.), about(70.)] };
            let clear = field.parts.iter().all(|part| part.swept([x, z], to, pad).is_none());
            assert_eq!(field.clear([x, z], to, pad, 1.8, |_| 0.), clear);
            (met, stopped) = (met + over.len(), stopped + usize::from(!clear));
        }
    }
    assert!(met > 4000 && (4000..15000).contains(&stopped), "{met} met, {stopped} stopped");
}

#[test]
fn a_walk_on_a_slope_is_stopped_by_what_is_clear_of_it_half_way() {
    let mut field = Field::default();
    // A deck as thick as a step, and a beam over it that a body goes under upright.
    assert!(field.register([0., 0.2, 0.], [6., 0.4, 6.], 0., Kind::Deck));
    assert!(field.register([0., 2.6, 0.], [6., 0.4, 6.], 0., Kind::Deck));
    let walks = |from: f64, to: f64, feet: [f64; 2]| {
        field.clear([from, 0.], [to, 0.], 0.2, 1.75, |t| feet[0] + (feet[1] - feet[0]) * t)
    };
    assert!(walks(-5., 5., [0.42, 0.42]));
    // Its feet are too low as it reaches the deck, or its head too high as it leaves the beam.
    assert!(!walks(-5., 5., [0.1, 0.8]) && !walks(5., -5., [0.42, 0.8]));
    // Whoever is already in there may leave, and is stopped by the rest of it all the same.
    assert!(walks(0., 5., [0.3, 0.8]) && !walks(0., 5., [0.3, 0.3]));
}

#[test]
fn a_copy_shares_where_the_parts_stand_and_not_what_breaks_them() {
    let mut field = Field::default();
    for x in [0., 2., 4., 6.] {
        assert!(field.register([x, 1., 0.], [1., 2., 0.6], 0., Kind::Rail));
    }
    let copy = field.clone();
    for at in 1..=4 {
        assert!(field.fire([0., 1., 5.], FORWARD, 9., Action::Shot, f64::from(at), false));
    }
    assert_eq!((field.broken(), copy.broken()), (1, 0));
    assert!(copy.parts.iter().all(|part| part.state == SOUND));
    assert!(Arc::ptr_eq(&field.squares, &copy.squares) && Arc::ptr_eq(&field.rows, &copy.rows));
}

#[test]
fn rail_cases_are_independent_and_never_float_after_a_collapse() {
    let mut field = Field::default();
    for x in [0., 1., 2., 3.] {
        assert!(field.register([x, 0.6, 0.], [0.96, 1.2, 0.68], 0., Kind::Rail));
    }
    for x in [1., 2., 4.] {
        assert!(field.register([x, 1.4, 0.], [0.72, 0.4, 0.5], 0., Kind::Bay));
    }
    let eye = [1., 1.4, 2.];
    assert_eq!(field.nearest(eye, FORWARD, 4.), Some((4, 1.75)));
    assert!(field.blocked([1., 1.21, 0.], 0.25, 1.7));
    for t in 1..=4 {
        assert!(field.fire(eye, FORWARD, 4., Action::Shot, f64::from(t), false));
    }
    assert!(field.stands(1));
    assert!(!field.blocked([1., 1.21, 0.], 0.25, 1.7));
    assert!(field.nearest(eye, FORWARD, 4.).is_none());
    for x in [0., 3.] {
        assert!(field.shoot([x, 0.6, 2.], FORWARD, 4., 4, 7.).is_some());
    }
    assert_eq!(field.parts[4].state.at, 4.);
    assert_eq!(field.parts[5].state.at, 7.);
    assert_eq!(field.broken(), 6);
    assert!(field.stands(6));
    assert!(field.nearest([2., 1.4, 2.], FORWARD, 4.).is_none());
}
