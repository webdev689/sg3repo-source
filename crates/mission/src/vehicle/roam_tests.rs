//! Free driving, on a flat course of the tests' own with a wall, a crate, a row of rails and a bank on it.
use super::super::arms::Arms;
use super::super::crash::Ground;
use super::super::drive::Controls;
use super::super::{Frame, Vehicle};
use super::{Knock, Roam};
use crate::flicker::Flicker;
use crate::land::Land;
use crate::land::ground::{self, Ground as Course, Solid};
use crate::maths::{angle, hypot, max};
use crate::run::Run;
use crate::stage::Stage;
use crate::tables::Kind;
use crate::tick::DT;
use crate::{Input, Options, Profile};

const AHEAD: Controls = Controls { throttle: 1., steer: 0., brake: false };
const BRAKE: Controls = Controls { throttle: 0., steer: 0., brake: true };
const NONE: Controls = Controls { throttle: 0., steer: 0., brake: false };

/// Flat paving with these solids on it, and what else its height does.
fn course(solids: &[Solid], height: &dyn Fn(f64, f64) -> f64, flags: u8) -> Run {
    let bytes = ground::bytes(&Course {
        west: -200,
        north: -200,
        side: 401,
        height,
        flags: &|_, _| flags,
        sides: &[(0., 190.), (90., 190.), (180., 190.), (270., 190.)],
        solids,
    });
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1847);
    run.stand_on(Land::read(&bytes).expect("a ground"));
    run
}

fn flat(solids: &[Solid]) -> Run {
    course(solids, &|_, _| 0., 2)
}

fn car(run: &Run, frame: Frame, [x, z]: [f64; 2]) -> Vehicle {
    let mut car = Vehicle::new(1, frame, None, [x, 0., z], 0.);
    let arms = match frame {
        Frame::Panther => Arms::Roof,
        Frame::Meerkat => Arms::Cannon,
        Frame::Mastiff => Arms::Machine,
    };
    car.roam = Some(Roam::new(arms, 0));
    car.rest(&Ground::about(run, &car));
    car
}

/// Ticks at the controls, breaking whatever it breaks, and every knock it took.
fn drive(run: &mut Run, car: &mut Vehicle, seconds: f64, controls: Controls, hand: bool) -> Vec<Knock> {
    let mut knocks = Vec::new();
    for _ in 0..(seconds * 120.) as usize {
        let knock = car.step(controls, hand, &Ground::about(run, car), DT / 2.);
        if let Some(Knock::Broke { id, at, way, .. }) = knock {
            run.land.as_mut().expect("land").field.ram(id, at, way, run.t);
        }
        knocks.extend(knock);
    }
    knocks
}

fn state(car: &Vehicle) -> Roam {
    car.roam.expect("it roams")
}

#[test]
fn the_roof_gun_and_its_sight_follow_a_soldier_thrown_by_a_blast() {
    let mut run = flat(&[]);
    let panther = car(&run, Frame::Panther, [0., 0.]);
    let who = run.spawn(Kind::Husk, 0., -10., 0.);
    let mut foe = run.host.remove(who);
    foe.ordeal.throw([0., 16., 0.], 4.);
    run.undergo(&mut foe, 0.3);
    let middle = foe.ordeal.up() + foe.size() * 0.55;
    assert!(middle > 3.);
    run.host.push(foe);
    let way = [0., 0., -1.];
    for (y, hits) in [(1., false), (middle, true)] {
        let from = [0., y, 0.];
        let met = run.meets(&panther, from, way, 30.).1;
        assert_eq!(matches!(met, super::super::gunner::Met::Soldier(_)), hits);
        assert_eq!(run.near_middle(from, way).is_some(), hits);
    }
}

#[test]
fn it_stands_level_and_still_on_its_springs() {
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let mut run = flat(&[]);
        let mut car = car(&run, frame, [0., 0.]);
        let knocks = drive(&mut run, &mut car, 3., NONE, false);
        assert!(knocks.is_empty(), "{knocks:?}");
        assert!(car.y.abs() < 0.06 && car.motion.pitch.abs() < 0.01 && car.motion.roll.abs() < 0.01, "{car:?}");
        assert!(hypot(&[car.x, car.z]) < 0.01 && state(&car).springs.contact > 0.99);
        assert!(state(&car).settled(&car, 0.1));
    }
}

#[test]
fn each_reaches_its_own_top_speed_and_stops() {
    for (frame, low, high) in [(Frame::Panther, 22.5, 24.5), (Frame::Meerkat, 10.4, 11.4), (Frame::Mastiff, 6.49, 6.51)]
    {
        let mut run = flat(&[]);
        let mut car = car(&run, frame, [0., 180.]);
        drive(&mut run, &mut car, 11., AHEAD, false);
        assert!((low..high).contains(&car.motion.speed), "{} at {}", frame.name(), car.motion.speed);
        assert!(car.x.abs() < 0.05 && car.y.abs() < 0.12, "{} at {} {}", frame.name(), car.x, car.y);
        drive(&mut run, &mut car, 3., BRAKE, false);
        assert!(car.motion.speed.abs() < 0.05, "{} rolls on at {}", frame.name(), car.motion.speed);
    }
}

#[test]
fn soft_ground_is_slower_than_paving() {
    let far = |flags| {
        let mut run = course(&[], &|_, _| 0., flags);
        let mut car = car(&run, Frame::Panther, [0., 150.]);
        drive(&mut run, &mut car, 5., AHEAD, false);
        150. - car.z
    };
    assert!(far(2) > far(0) + 2., "{} against {}", far(2), far(0));
}

#[test]
fn a_belt_turns_on_the_spot_and_a_wheel_does_not() {
    let turned = |frame| {
        let mut run = flat(&[]);
        let mut car = car(&run, frame, [0., 0.]);
        drive(&mut run, &mut car, 2., Controls { steer: 1., ..NONE }, false);
        (car.yaw, hypot(&[car.x, car.z]))
    };
    let (yaw, moved) = turned(Frame::Meerkat);
    assert!(yaw > 1.5 && moved < 0.4, "{yaw} after {moved} m");
    assert!(turned(Frame::Panther).0.abs() < 0.01);
}

#[test]
fn a_wall_stops_it_and_bends_its_front_and_it_can_back_away() {
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let mut run = flat(&[(0, [0., 0., -30.], [20., 4., 1.], 0.)]);
        let mut car = car(&run, frame, [0., 0.]);
        let knocks = drive(&mut run, &mut car, 5., AHEAD, false);
        assert!(matches!(knocks[0], Knock::Struck { speed, .. } if speed > 5.), "{knocks:?}");
        let nose = car.z - frame.size()[2];
        assert!((-29.6..-29.2).contains(&nose), "{}'s nose is at {nose}", frame.name());
        let [front, right, rear, left] = state(&car).condition.sides;
        assert!(front > 0.03 && rear == 0. && right < front && left < front, "{:?}", state(&car).condition);
        drive(&mut run, &mut car, 3., Controls { throttle: -1., ..NONE }, false);
        assert!(car.z - frame.size()[2] > -26., "{} is held at {}", frame.name(), car.z);
    }
}

#[test]
fn a_walkers_legs_run_down_the_pace_a_wall_took_from_it_at_once() {
    let mut run = flat(&[(0, [0., 0., -30.], [20., 6., 1.], 0.)]);
    let mut car = car(&run, Frame::Mastiff, [0., 0.]);
    let pace = |car: &Vehicle| car.motion.speed + state(car).legs[0];
    let mut hit = false;
    for _ in 0..600 {
        let was = car;
        drive(&mut run, &mut car, DT / 2., AHEAD, true);
        if !hit && car.motion.speed < was.motion.speed - 1. {
            hit = true;
            assert!(was.motion.speed > 9. && car.motion.speed < 1.);
        } else if !hit {
            assert_eq!(state(&car).legs, [0.; 2]);
        }
        assert!(pace(&was) - pace(&car) < 0.5, "{} after {}", pace(&car), pace(&was));
    }
    assert!(hit);
    assert_eq!(state(&car).legs, [0.; 2]);
}

#[test]
fn a_blow_from_either_way_counts_while_the_legs_still_run_down_the_last() {
    for had in [0., 0.4, 5.] {
        for left in [had - 9., had + 9.] {
            assert!((super::eased(had, left, DT / 2.) - left).abs() < 0.25);
        }
    }
    assert_eq!([super::eased(0., 0.3, DT / 2.), super::eased(0.1, -0.1, DT / 2.)], [0.; 2]);
}

#[test]
fn a_crate_breaks_at_speed_and_a_tank_leans_through_what_it_meets_slowly() {
    let crate_at = |z: f64| -> Solid { (1, [0., 0., z], [1.2, 1.2, 1.2], 0.) };
    let mut run = flat(&[crate_at(-40.)]);
    let mut fast = car(&run, Frame::Panther, [0., 0.]);
    let knocks = drive(&mut run, &mut fast, 4., AHEAD, false);
    assert!(matches!(knocks[0], Knock::Broke { id: 0, .. }), "{knocks:?}");
    assert!(fast.z < -45. && !run.land.as_ref().expect("land").field.stands(0));
    // A tank with its nose against a taller block cannot break it at a blow, and pushes until it gives.
    let mut run = flat(&[(1, [0., 0., -5.], [2., 2.2, 1.2], 0.)]);
    let mut tank = car(&run, Frame::Meerkat, [0., 0.]);
    let knocks = drive(&mut run, &mut tank, 6., AHEAD, false);
    assert!(knocks.iter().any(|knock| matches!(knock, Knock::Broke { id: 0, .. })), "{knocks:?}");
    assert!(tank.z < -8., "it is still at {}", tank.z);
}

#[test]
fn a_low_step_is_driven_over() {
    let mut run = flat(&[(0, [0., 0., -12.], [20., 0.3, 5.], 0.)]);
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let mut car = car(&run, frame, [0., 0.]);
        let mut high = 0.;
        for _ in 0..50 {
            drive(&mut run, &mut car, 0.1, Controls { throttle: 0.6, ..NONE }, false);
            high = max(high, car.y);
        }
        assert!(high > 0.15 && car.z < -14., "{} got {high} up and to {}", frame.name(), car.z);
    }
}

#[test]
fn the_hull_crosses_the_mission_line_but_keeps_to_the_terrain() {
    let mut run = flat(&[]);
    let mut car = car(&run, Frame::Panther, [0., -150.]);
    drive(&mut run, &mut car, 6., AHEAD, false);
    let nose = car.z - car.frame.size()[2];
    assert!((-200.4..-198.).contains(&nose), "its nose is at {nose}");
}

#[test]
fn it_takes_off_over_a_bank_and_comes_down_hard() {
    // A ramp two metres high that ends in a drop.
    let bank = |_: f64, z: f64| if (-60. ..=-48.).contains(&z) { (-48. - z) / 6. } else { 0. };
    let mut run = course(&[], &bank, 2);
    let mut car = car(&run, Frame::Panther, [0., 0.]);
    let (mut air, mut landed) = (false, 0.);
    for _ in 0..70 {
        for knock in drive(&mut run, &mut car, 0.1, AHEAD, false) {
            if let Knock::Landed { speed } = knock {
                landed = max(landed, speed);
            }
        }
        air |= state(&car).springs.contact == 0.;
    }
    assert!(air && landed > 2., "in the air {air}, down at {landed}");
    assert!(car.y.abs() < 0.2 && car.z < -80., "{} at {}", car.y, car.z);
}

#[test]
fn the_panther_caught_sideways_rolls_over_and_is_set_right() {
    let mut run = course(&[], &|_, _| 0., 0);
    let mut car = car(&run, Frame::Panther, [0., 0.]);
    drive(&mut run, &mut car, 1., NONE, false);
    let mut roam = state(&car);
    (car.motion.slip, car.motion.speed) = (11., 6.);
    car.tips_over(&mut roam, &Ground::about(&run, &car));
    car.roam = Some(roam);
    assert!(roam.tumble.is_some());
    let mut most: f64 = 0.;
    for _ in 0..60 {
        drive(&mut run, &mut car, 0.1, NONE, false);
        most = max(most, car.motion.roll.abs());
        assert!(car.y > -0.6 && car.y < 4., "it is at {}", car.y);
    }
    assert!(most > 1.2, "it leaned {most}");
    let done = state(&car);
    assert!(done.tipped() || done.tumble.is_none(), "it still rolls");
    car.rest(&Ground::about(&run, &car));
    assert!(state(&car).settled(&car, 0.1) && car.motion.roll.abs() < 0.05);
}

#[test]
fn the_guns_kick_rocks_it_and_moves_it_little() {
    let mut run = flat(&[]);
    let mut car = car(&run, Frame::Meerkat, [0., 0.]);
    drive(&mut run, &mut car, 1., NONE, false);
    car.kick(1.7);
    let mut pitch: f64 = 0.;
    for _ in 0..10 {
        drive(&mut run, &mut car, 0.05, NONE, false);
        pitch = max(pitch, car.motion.pitch.abs());
    }
    drive(&mut run, &mut car, 2., NONE, false);
    assert!((0.005..0.2).contains(&pitch), "it rocked {pitch}");
    assert!(hypot(&[car.x, car.z]) < 0.5 && car.motion.speed == 0., "{} {}", car.x, car.z);
}

#[test]
fn a_drill_straightens_a_crushed_panel_over_time() {
    let mut run = flat(&[(0, [0., 0., -30.], [20., 4., 1.], 0.)]);
    let mut car = car(&run, Frame::Panther, [0., 0.]);
    drive(&mut run, &mut car, 4., AHEAD, false);
    drive(&mut run, &mut car, 1.5, BRAKE, false);
    let mut roam = state(&car);
    assert!(roam.condition.needs_mending());
    roam.condition.sides[0] = 1.;
    let ticks = (0..200)
        .position(|_| {
            roam.condition.mend(DT);
            !roam.condition.needs_mending()
        })
        .expect("mended")
        + 1;
    assert!((86..=89).contains(&ticks), "{ticks} ticks");
    assert!(!roam.condition.needs_mending());
}

/// Another army's Panther, 20 m north of a commander whose guns are in orbit.
fn hunted(frame: Frame) -> (Run, u32) {
    let mut run = flat(&[]);
    (run.player.x, run.player.z) = (0., 20.);
    let mut foe = Vehicle::new(7, frame, None, [2., 0., 0.], 0.);
    foe.hostile = true;
    run.vehicles.push(foe);
    (run, 7)
}

#[test]
fn what_comes_from_orbit_finds_an_enemys_vehicle() {
    use crate::ordnance::{BEAM, RAILCANNON};
    for (piece, seconds, wreck) in [(RAILCANNON, 4., true), (BEAM, 9., false)] {
        let (mut run, id) = hunted(Frame::Meerkat);
        run.begin_piece(&crate::support::Flight { slot: piece, age: crate::ordnance::LOCK, x: 0., z: 0., yaw: 0. });
        for _ in 0..(seconds * 60.) as usize {
            run.t += DT;
            run.advance_works(DT);
        }
        let hp = run.vehicle(id).expect("it lies there").hp;
        assert!(if wreck { hp == 0. } else { hp < 300. }, "{piece}: {hp}");
    }
}

#[test]
fn aim_assistance_never_marks_one_between_two_places() {
    let mut run = flat(&[]);
    (run.player.x, run.player.z) = (0., 20.);
    let [shifts, stands] = [0., 0.5].map(|x| run.spawn(Kind::Husk, x, -10., 0.));
    for foe in &mut run.host {
        foe.t = 1.;
    }
    let mark = |run: &Run| run.near_middle([0., 1.2, 20.], [0., 0., -1.]).map(|(id, _)| id);
    assert_eq!(mark(&run), Some(run.host[shifts].id), "the one ahead");
    let mut foe = run.host[shifts].clone();
    foe.flicker = Some(Flicker::new(1847, false));
    let phased = (0..1200).any(|_| {
        run.advance_flicker(&mut foe, DT);
        foe.phased()
    });
    assert!(phased, "it never moves off");
    (foe.x, foe.z) = (0., -10.);
    run.host[shifts] = foe;
    assert_eq!(mark(&run), Some(run.host[stands].id), "the one a round can hit");
    run.host.truncate(1);
    assert_eq!(mark(&run), None);
}

#[test]
fn a_gravity_well_draws_in_and_closes_though_its_owner_has_got_in() {
    let mut run = flat(&[]);
    run.stage = Stage { play: true, combat: true, outside: true, field_support: true, mission: 1, ..Stage::default() };
    run.land.as_mut().expect("land").lead(0., -100., 2.);
    let mut mine = Vehicle::new(8, Frame::Panther, None, [2., 0., 24.], 0.);
    mine.roam = Some(Roam::new(Arms::Roof, 0));
    mine.rest(&Ground::about(&run, &mine));
    run.vehicles.push(mine);
    run.take_gun(8);
    let foe = run.spawn(Kind::Husk, 4., -10., 0.);
    run.host[foe].t = 1.;
    run.open_well([0., 0., -10.]);
    for _ in 0..150 {
        run.tick(&Input::default());
    }
    assert!(run.gunner.is_some() && run.wells.chain.is_none(), "it never closes");
    assert!(run.host[foe].hp < run.host[foe].full, "it never bit");
}

#[test]
fn a_called_vehicle_shoots_an_enemys_and_never_its_own() {
    for arms in
        [Arms::Autocannon, Arms::Cannon, Arms::Launcher, Arms::Machine, Arms::Repeater, Arms::Siege, Arms::Salvo]
    {
        let frame = arms.frame();
        let (mut run, id) = hunted(Frame::Panther);
        let mut mine = Vehicle::new(8, frame, None, [2., 0., 24.], 0.);
        mine.roam = Some(Roam::new(arms, 0));
        mine.rest(&Ground::about(&run, &mine));
        run.vehicles.push(mine);
        let mut left = Vec::new();
        for _ in 0..300 {
            run.t += DT;
            let target = [2., 1.2, 2.5];
            let mine = run.car(8).expect("mine");
            mine.cycle(DT);
            mine.lay(target, DT);
            let now = run.t;
            let fires = run.t > 1.5 && run.car(8).expect("mine").fire(now);
            if fires {
                let mine = *run.vehicle(8).expect("mine");
                run.shell(&mine);
            }
            run.fly_rounds(DT);
            left.push(run.vehicle(id).map_or(0., |car| car.hp));
        }
        assert!(left.last().is_some_and(|&hp| hp < 80.), "{}: {:?}", arms.name(), left.last());
        assert!((run.vehicle(8).expect("mine").hp - frame.hull()).abs() < 1e-9);
    }
}

/// Ground that rises to the north from the course's middle at `degrees`.
fn hill(degrees: f64) -> Run {
    let rise = libm::tan(degrees.to_radians());
    course(&[], &move |_, z| max(0., -z) * rise, 0)
}

#[test]
fn each_climbs_what_a_soldier_can_walk_up_from_a_standstill_and_beaten_up() {
    for (frame, harm) in
        [Frame::Panther, Frame::Meerkat, Frame::Mastiff].into_iter().flat_map(|frame| [(frame, 0.), (frame, 1.)])
    {
        for degrees in [10., 20., 30., 40.] {
            let mut run = hill(degrees);
            let mut car = car(&run, frame, [0., -20.]);
            car.roam.as_mut().expect("it roams").condition.sides = [harm; 4];
            drive(&mut run, &mut car, 4., AHEAD, false);
            let (went, contact) = (-20. - car.z, state(&car).springs.contact);
            assert!(went > 6. && contact > 0.8, "{} at {degrees}, bent {harm}: {went} m, {contact}", frame.name());
            // It holds on the brake and backs down again.
            let high = car.y;
            drive(&mut run, &mut car, 2., BRAKE, false);
            drive(&mut run, &mut car, 2., Controls { throttle: -1., ..NONE }, false);
            assert!(car.y < high, "{} at {degrees}", frame.name());
            // Held there on the brake, it sets off up again as soon as it is asked to.
            for back in [false, true] {
                car.yaw = if back { core::f64::consts::PI } else { 0. };
                car.turret.yaw = car.yaw;
                car.rest(&Ground::about(&run, &car));
                drive(&mut run, &mut car, 3., BRAKE, false);
                let low = car.y;
                drive(&mut run, &mut car, 3., if back { Controls { throttle: -1., ..NONE } } else { AHEAD }, false);
                // Its reverse is weaker: beaten up, on the steepest, that only holds it.
                let least = if back && harm > 0. { -0.05 } else { 0.6 };
                assert!(car.y > low + least, "{} at {degrees}, bent {harm}: {}", frame.name(), car.y - low);
            }
        }
    }
}

#[test]
fn the_roof_gun_points_at_what_it_is_laid_on_however_the_hull_stands() {
    for degrees in [0., 15., 35.] {
        for yaw in [0., 0.8, 1.6, 3., -2.] {
            let run = hill(degrees);
            let mut car = car(&run, Frame::Panther, [0., -40.]);
            car.yaw = yaw;
            car.rest(&Ground::about(&run, &car));
            for turn in 0..8 {
                let (sin, cos) = libm::sincos(f64::from(turn) * 0.785);
                let [x, z] = [car.x + 45. * sin, car.z - 45. * cos];
                let at = [x, max(0., -z) * libm::tan(degrees.to_radians()) + 1., z];
                car.point_at(at);
                let (muzzle, way) = (car.muzzle(), car.gun().1);
                let line: [f64; 3] = core::array::from_fn(|i| at[i] - muzzle[i]);
                let far: f64 = (0..3).map(|i| line[i] * way[i]).sum();
                let off: [f64; 3] = core::array::from_fn(|i| line[i] - way[i] * far);
                assert!(far > 40. && hypot(&off) < 0.05, "{degrees} {yaw} {turn}: {off:?}");
            }
        }
    }
}

#[test]
fn a_gun_that_cannot_tilt_as_far_as_it_is_asked_still_points_that_way_over_the_ground() {
    for (yaw, turn) in (0..64).map(|i| (f64::from(i / 8) * 0.785, f64::from(i % 8) * 0.785 + 0.3)) {
        let run = hill(30.);
        let mut tank = car(&run, Frame::Meerkat, [0., -40.]);
        tank.roam.as_mut().expect("it roams").arms = Arms::Launcher;
        let mut roof = car(&run, Frame::Panther, [0., -40.]);
        for car in [&mut tank, &mut roof] {
            car.yaw = yaw;
            car.rest(&Ground::about(&run, car));
        }
        // Beyond the reach of one, and under the feet of the other.
        let [far, near] = [150., 5.].map(|off| [off * libm::sin(turn), 0., -40. - off * libm::cos(turn)]);
        (0..360).for_each(|_| tank.lay([far[0], tank.y, far[2]], DT));
        roof.point_at([near[0], roof.y - 6., near[2]]);
        for (car, at) in [(tank, far), (roof, near)] {
            let (joint, axes) = car.trunnion();
            let off = angle(libm::atan2(-axes[2][0], axes[2][2]) - libm::atan2(at[0] - joint[0], joint[2] - at[2]));
            // The turret turns a little behind where the gun tilts: a hand's length, that near.
            assert!(off.abs() < 0.05, "{} at {yaw}, to {turn}: {off}", car.frame.name());
        }
    }
}

#[test]
fn mastiff_drives_and_shoots_from_one_seat_and_walks_relative_to_its_look() {
    use crate::Held;
    use crate::vehicle::seats::Chair;
    let mut run = flat(&[]);
    let mastiff = car(&run, Frame::Mastiff, [0., 0.]);
    run.vehicles.push(mastiff);
    assert!(!run.vacant_chair(&mastiff, Chair::Gun));
    assert!(Chair::Wheel.guns(&mastiff));
    run.stage.play = true;
    (run.player.x, run.player.z, run.player.motion.height) = (-2., 0., 0.);
    for _ in 0..26 {
        run.t += DT;
        run.work_door(true, DT);
    }
    assert!(run.riding());
    // While the hips still face north, look east. Left now means north.
    run.player.yaw = core::f64::consts::FRAC_PI_2;
    for _ in 0..60 {
        run.t += DT;
        run.rides(&Held { x: -1., fire: true, ..Held::default() }, DT);
    }
    let moved = run.vehicles[0];
    assert!(moved.z < -4. && moved.x.abs() < 0.14, "{moved:?}");
    assert!(moved.yaw > 1.2 && moved.turret.yaw > 1.4);
    assert!(moved.motion.travel[0] > 4. && !moved.braced());
    assert_eq!(moved.rounds(), [228, 240]);
    for _ in 0..36 {
        run.t += DT;
        run.rides(&Held { brake: true, ..Held::default() }, DT);
    }
    assert!(run.vehicles[0].braced());
    assert!(!state(&run.vehicles[0]).tumbles());
}

#[test]
fn mastiff_sprints_in_any_direction_and_a_wall_stops_its_stride() {
    for (ahead, right) in [(1., 0.), (-1., 0.), (0., 1.), (1., -1.)] {
        let mut run = flat(&[]);
        let mut walker = car(&run, Frame::Mastiff, [0., 0.]);
        let moves = Controls { throttle: ahead, steer: right, brake: false };
        drive(&mut run, &mut walker, 2., moves, true);
        let pace = hypot(&[walker.motion.speed, walker.motion.slip]);
        assert!((pace - 10.).abs() < 0.01 && state(&walker).tumble.is_none());
        assert!((walker.motion.travel[0] - hypot(&[walker.x, walker.z])).abs() < 0.02);
    }
    let mut run = flat(&[(0, [0., 0., -18.], [20., 5., 1.], 0.)]);
    let mut walker = car(&run, Frame::Mastiff, [0., 0.]);
    drive(&mut run, &mut walker, 4., AHEAD, true);
    let before = walker.motion.travel[0];
    drive(&mut run, &mut walker, 1., AHEAD, true);
    assert!(walker.z > -17. && walker.motion.travel[0] - before < 0.4, "{walker:?}");
}

#[test]
fn mastiff_machine_gun_locks_and_cools_without_using_rounds() {
    let mut run = flat(&[]);
    let walker = car(&run, Frame::Mastiff, [0., 0.]);
    assert_eq!(walker.gun().0, [0.42, 3.4, -1.]);
    assert!((walker.muzzle()[2] + 3.36).abs() < 1e-9);
    assert_eq!(Arms::Machine.stock(3), 360);
    run.vehicles.push(walker);
    for _ in 0..240 {
        run.t += DT;
        run.vehicles[0].cycle(DT);
        run.pull(1);
    }
    assert_eq!(run.vehicles[0].turret.spent, 47);
    assert!(run.vehicles[0].turret.locked);
    assert!(run.pull(1).is_none());
    for _ in 0..210 {
        run.vehicles[0].cycle(DT);
    }
    assert!(!run.vehicles[0].turret.locked);
    assert_eq!(run.vehicles[0].rounds(), [193, 240]);
    assert!(run.pull(1).is_some());
    assert_eq!(run.vehicles[0].rounds(), [192, 240]);
}

#[test]
fn mastiff_bracing_tightens_the_shot_and_cuts_kick_and_shake() {
    use crate::json::{Text, Value, Writer, parse};
    let shot = |arms, brace| {
        let mut run = flat(&[]);
        let mut walker = car(&run, Frame::Mastiff, [0., 0.]);
        walker.roam.as_mut().expect("gear").arms = arms;
        drive(&mut run, &mut walker, 1., if brace { BRAKE } else { NONE }, false);
        assert_eq!(walker.braced(), brace);
        run.vehicles.push(walker);
        run.shell(&walker);
        // The same random draws in both runs isolate the dispersion of the actual projectile.
        let mut text = Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "{");
        run.write_rounds(&mut out);
        out.close("}");
        let packet = parse(&text.0).expect("projectile packet");
        let Some(Value::Array(rounds)) = packet.get("rounds") else { panic!("no round") };
        let Some(Value::Array(speed)) = rounds[0].get("speed") else { panic!("no velocity") };
        let stray = speed[0].number().expect("horizontal velocity").abs();
        (run.shake, run.vehicles[0].motion.rates[0], stray)
    };
    for arms in [Arms::Machine, Arms::Repeater, Arms::Siege, Arms::Salvo] {
        let (shake, kick, spread) = shot(arms, false);
        let (braced, steady, tight) = shot(arms, true);
        let most = if arms == Arms::Siege { 0.21 } else { 0.41 };
        assert!(braced < shake * most && steady < kick * most && tight < spread * most, "{arms:?}");
    }
}

#[test]
fn each_mastiff_tests_for_cover_right_up_to_its_own_muzzle() {
    for (arms, bore) in [(Arms::Machine, 2.36), (Arms::Repeater, 2.64), (Arms::Siege, 2.88), (Arms::Salvo, 2.12)] {
        let tip = -1. - bore;
        for (z, blocked) in [(tip + 0.1, true), (tip - 0.1, false)] {
            let mut run = flat(&[(0, [0., 0., z], [5., 5., 0.1], 0.)]);
            let mut walker = car(&run, Frame::Mastiff, [0., 0.]);
            walker.roam.as_mut().expect("gear").arms = arms;
            assert!((walker.muzzle()[2] - tip).abs() < 1e-9);
            let at = run.falls_on(&walker).expect("a wall in the line of fire");
            assert!((at[2] - z).abs() < 0.06);
            run.shell(&walker);
            assert_eq!(run.works.rounds.is_empty(), blocked, "{arms:?} at {z}");
        }
    }
}

#[path = "boost_tests.rs"]
mod boost;

#[path = "balance_tests.rs"]
mod balance;

#[path = "bridge_tests.rs"]
mod bridge;

#[path = "mass_tests.rs"]
mod mass;

#[path = "impact_tests.rs"]
mod impacts;
