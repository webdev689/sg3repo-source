//! A vehicle on or under a road's bridge or on a hillside, and whoever is on foot by it or in another, on the same
//! course as the other vehicles.
use super::{AHEAD, Course, Frame, Ground, Land, Run, Solid, Vehicle, car, drive, flat, ground, hill};
use crate::traversal::Motion;
use crate::vehicle::leaves::{Lane, Pose};
use crate::vehicle::seats::Chair;

const DECK: Solid = (8, [0., 4., 0.], [12., 1., 80.], 0.);

#[test]
fn a_soldier_rounds_a_turned_hull_at_the_same_radius_as_a_wall() {
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let hull = Vehicle::new(1, frame, None, [2., 0., -4.], 0.71);
        let [wide, _, long] = frame.size();
        for (offset, touches) in [(0.2, true), (0.3, false)] {
            let [x, _, z] = hull.point([wide + offset, 0., long + offset]);
            assert_eq!(hull.covers(x, z, 0.35), touches, "{frame:?} at {offset}");
        }
        assert!(hull.covers(hull.x, hull.z, 0.));
    }
}

fn crew_clear(run: &Run, hull: &Vehicle) -> bool {
    let land = run.land.as_ref().expect("land");
    let lane = Lane { run, land, frame: hull.frame, ignore: None, bypass: false, closure: None };
    lane.clear(Pose { at: [hull.x, hull.z], yaw: hull.yaw }, 0.)
}

#[test]
fn every_frame_can_follow_the_level_shoulder_right_up_to_a_cliff() {
    let bytes = ground::bytes(&Course {
        west: -40,
        north: -40,
        side: 81,
        height: &|x, _| if x > 3. { 3. * (x - 3.) } else { 0. },
        flags: &|x, _| if x >= 3. { 1 | 8 } else { 0 },
        sides: &[(0., 39.), (90., 39.), (180., 39.), (270., 39.)],
        solids: &[],
    });
    let mut run = flat(&[]);
    run.stand_on(Land::read(&bytes).expect("cliff"));
    assert!(!run.land.as_ref().expect("land").open(2.9, 0.), "the route sample covers the shoulder");
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let mut hull = car(&run, frame, [2.9 - frame.size()[0], 0.]);
        assert!(crew_clear(&run, &hull), "{frame:?}");
        assert!(Ground::about(&run, &hull).bump(&hull, None).is_none());
        let cliff = Vehicle { x: hull.x + 0.2, ..hull };
        assert!(Ground::about(&run, &cliff).bump(&cliff, None).is_some());
        assert!(!crew_clear(&run, &cliff));
        let knocks = drive(&mut run, &mut hull, 2., AHEAD, false);
        assert!(knocks.is_empty() && hull.z < -5., "{frame:?} at {}: {knocks:?}", hull.z);
    }
}

#[test]
fn a_flight_supports_each_wheel_at_its_tread_and_stops_the_roof_only_where_it_touches() {
    // A narrow flight cuts across the hull without either footprint containing a corner of the other.
    for (tag, sign, yaw) in [(4, 1., 0.), (5, -1., 0.73)] {
        let run = flat(&[(tag, [0.; 3], [0.4, 12., 20.], yaw)]);
        let at = |along: f64| [sign * along * libm::sin(yaw), 0., sign * along * libm::cos(yaw)];
        for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
            let [_, high] = frame.clearance();
            let long = frame.size()[2];
            let hull = Vehicle::new(1, frame, None, at(7.), -yaw);
            let ground = Ground::about(&run, &hull);
            assert!(ground.bump(&hull, None).is_none() && crew_clear(&run, &hull), "{frame:?}");
            let [x, _, z] = at(-9.5);
            assert!((ground.floor(x, z, 0.5) - 0.3).abs() < 1e-6);
            assert_eq!(ground.floor(x, z, 0.2), 0.);
            if frame == Frame::Mastiff {
                let roof = 6. + (7. - long) * 0.6 - 0.16 - high;
                assert!((ground.headroom(&hull) - roof).abs() < 1e-6);
            }
            // The middle of the roof still fits but its leading edge no longer does.
            let low = Vehicle::new(1, frame, None, at((high + 0.16 - 6.) / 0.6 + long * 0.5), -yaw);
            assert!(!crew_clear(&run, &low));
            let bump = Ground::about(&run, &low).bump(&low, None).expect("a corner catches");
            let [x, y, z] = bump.at;
            let top = 6. + 0.6 * sign * (x * libm::sin(yaw) + z * libm::cos(yaw));
            assert_eq!(bump.id, Some(0));
            assert!(y <= high && (top - 0.16..=top).contains(&y));
        }
    }
}

fn stands(run: &mut Run, [x, z]: [f64; 2], feet: f64) {
    (run.player.x, run.player.z) = (x, z);
    run.player.motion = Motion::standing(feet);
    run.player.y = feet + 1.61;
}

#[test]
fn a_hull_on_one_floor_of_a_bridge_is_nothing_to_whoever_is_on_the_other() {
    let aside = |x: f64, z: f64| Some([x + 3., z]);
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        for (hull, feet) in [(5., 0.), (0., 5.), (0., 0.), (5., 5.)] {
            let mut run = flat(&[DECK]);
            let it = Vehicle { y: hull, ..car(&run, frame, [0., 0.]) };
            run.vehicles.push(it);
            stands(&mut run, [0.3, 0.], feet);
            let meets = hull == feet;
            let said = format!("{frame:?} at {hull} and a soldier at {feet}");
            assert_eq!(run.support_from(0.3, 0., feet) > feet, meets, "{said}");
            assert_eq!(run.push_squad(&it, aside).len(), usize::from(meets), "{said}");
            assert_eq!(run.player.x == 0.3, !meets, "{said}");
        }
    }
}

#[test]
fn a_gun_on_a_bridge_is_offered_on_its_deck_and_not_under_it() {
    let mut run = flat(&[DECK]);
    run.stage.play = true;
    let it = Vehicle::new(1, Frame::Panther, None, [0., 5., 0.], 0.);
    let beside = [Frame::Panther.size()[0] + 0.8, 0.];
    for (feet, offered) in [(5., true), (0., false)] {
        stands(&mut run, beside, feet);
        assert_eq!(run.could_man(&it), offered, "from {feet} m up");
    }
}

#[test]
fn a_hull_parked_on_a_hillside_is_solid_from_end_to_end() {
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let mut run = hill(35.);
        let it = car(&run, frame, [0., -20.]);
        run.vehicles.push(it);
        for end in [-1., 1.] {
            let [x, _, z] = it.point([0., 0., end * (frame.size()[2] - 0.3)]);
            assert!(run.hull_at(x, z, 0., run.floor(x, z)) > 0., "{frame:?} is open at its end {end}");
        }
    }
}

#[test]
fn a_hull_by_the_side_of_a_bridge_puts_nobody_off_it() {
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let mut run = flat(&[DECK]);
        let it = Vehicle { y: 5., ..car(&run, frame, [4.8, 0.]) };
        run.vehicles.push(it);
        stands(&mut run, [4.9, 0.], 5.);
        run.runs_down(it);
        assert!(run.player.x < 4.8 - frame.size()[0], "{frame:?} puts them at {}", run.player.x);
    }
}

#[test]
fn two_hulls_on_the_two_floors_of_a_low_bridge_never_meet() {
    let run = flat(&[(8, [0., 3.4, 0.], [12., 0.5, 80.], 0.)]);
    let pairs = [[Frame::Panther; 2], [Frame::Meerkat; 2], [Frame::Panther, Frame::Mastiff]];
    for [below, above] in pairs {
        let [under, over] =
            [(1, below, 0.), (2, above, 3.9)].map(|(id, frame, y)| Vehicle { id, y, ..car(&run, frame, [0., 0.]) });
        for (it, other) in [(under, over), (over, under)] {
            let mut run = run.clone();
            let bumps = |run: &Run| Ground::about(run, &it).bump(&it, None).is_some();
            run.vehicles.push(other);
            assert!(!bumps(&run), "{:?} at {} and {:?} at {}", it.frame, it.y, other.frame, other.y);
            run.vehicles[0].y = it.y;
            assert!(bumps(&run), "{:?} and {:?}, both at {}", it.frame, other.frame, it.y);
        }
    }
}

#[test]
fn a_crew_thrown_out_with_every_door_shut_stays_under_the_bridge_it_was_under() {
    let [half, _, long] = Frame::Panther.size();
    let wall = |x: f64, z: f64, wide: f64, deep: f64| (0, [x, 0., z], [wide, 3., deep], 0.);
    let sides = [half + 0.5, -half - 0.5].map(|x| wall(x, 0., 0.3, 2. * long + 1.6));
    let ends = [long + 0.6, -long - 0.6].map(|z| wall(0., z, 2. * half + 1.3, 0.3));
    let run = flat(&[DECK, sides[0], sides[1], ends[0], ends[1]]);
    let it = Vehicle { fielded: true, ..Vehicle::new(1, Frame::Panther, None, [0.; 3], 0.) };
    assert!(run.safe_exit(&it, Chair::Gun).is_none(), "every door is shut");
    assert_eq!(run.step_out(&it, Chair::Gun)[1], 0., "they are put up on the bridge");
}

#[test]
fn a_crew_can_leave_and_board_on_a_steep_bank_where_its_hull_can_stand() {
    // Every survey sample is closed for its slope alone, or, on the second bank, for good.
    for (flag, way_out) in [(1 | 8, true), (1, false)] {
        let bytes = ground::bytes(&Course {
            west: -40,
            north: -40,
            side: 81,
            height: &|x, _| 0.8 * x,
            flags: &|_, _| flag,
            sides: &[(0., 39.), (90., 39.), (180., 39.), (270., 39.)],
            solids: &[],
        });
        let mut run = flat(&[]);
        run.stand_on(Land::read(&bytes).expect("bank"));
        for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
            for fielded in [true, false] {
                let it = Vehicle { fielded, ..car(&run, frame, [0., 0.]) };
                assert_eq!(Ground::about(&run, &it).bump(&it, None).is_none(), way_out, "{frame:?} stands here");
                let exit = run.safe_exit(&it, Chair::Wheel);
                assert_eq!(exit.is_some(), way_out, "{frame:?}, fielded {fielded}");
                let Some([x, y, z]) = exit else { continue };
                stands(&mut run, [x, z], y);
                assert!(it.boarding_path(&run, &run.player), "{frame:?} takes them back");
                let land = run.land.as_ref().expect("land");
                assert_ne!(land.walk([x, z], x + 0.1, z, y), (x, z), "they can walk away");
            }
        }
    }
}

#[test]
fn a_gun_sight_stays_on_its_own_floor_and_zoom_only_changes_the_lens() {
    use crate::vehicle::turret::Sights;
    let deck = (8, [0., 2.6, 0.], [14., 0.7, 30.], 0.);
    let mut run = flat(&[deck]);
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let mut sights = Sights::new(frame);
        for level in [0., 3.3] {
            let it = Vehicle::new(1, frame, None, [0., level, 0.], 0.);
            for (yaw, pitch, close) in [(0., -0.05, 0.), (1.4, 0.42, 0.5), (-2.5, -0.3, 1.)] {
                (run.player.yaw, run.player.pitch, run.aim) = (yaw, pitch, close);
                let [eye, way] = sights.line(&run, &it);
                assert_eq!([eye[0], eye[2]], [it.x, it.z]);
                let high = if level == 0. { 2.6 - 0.22 } else { level + frame.optic() };
                assert!((eye[1] - high).abs() < 1e-5, "{frame:?} on {level}: {eye:?}");
                assert_eq!(way, crate::vehicle::turret::way(yaw, pitch));
            }
        }
    }
}
