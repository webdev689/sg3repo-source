//! A flat proving ground for in-mission escort, counterfire, salvage and player handover.

use super::*;
use crate::events::Held;
use crate::land::Land;
use crate::land::ground::{self, Ground as Course, Solid};
use crate::repairs::Carried;
use crate::tick::DT;
use crate::traversal::Motion;
use crate::{Options, Profile};
use core::f64::consts::PI;

const ORIGIN: [f64; 2] = [0., 0.];
const GATE: [f64; 2] = [0., -72.];
const FRAMES: [Frame; 3] = [Frame::Panther, Frame::Meerkat, Frame::Mastiff];

fn stand(run: &mut Run, [x, z]: [f64; 2]) {
    let me = &mut run.player;
    (me.x, me.y, me.z, me.motion) = (x, 1.61, z, Motion::standing(0.));
}

fn scene(solids: &[Solid]) -> Run {
    over(&|_, _| 0., solids)
}

/// The same with its ground at these heights.
fn over(height: &dyn Fn(f64, f64) -> f64, solids: &[Solid]) -> Run {
    let bytes = ground::bytes(&Course {
        west: -100,
        north: -100,
        side: 201,
        height,
        flags: &|_, _| 2,
        sides: &[(0., 90.), (90., 90.), (180., 90.), (270., 90.)],
        solids,
    });
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1847);
    let mut land = Land::read(&bytes).expect("a ground");
    land.lead(0., 0., 2.);
    run.stand_on(land);
    run.stage.play = true;
    run.stage.aboard = false;
    stand(&mut run, [-60., 60.]);
    run
}

fn deploy(frame: Frame, stranded: bool) -> (Run, MotorPool, u32) {
    let mut run = scene(&[]);
    let mut pool = MotorPool::default();
    let id = pool.deploy(&mut run, frame, Gun::Jovian, [ORIGIN, GATE], |_| true, stranded).expect("clear apron");
    assert!(pool.active());
    assert_eq!(pool.pos(&run, id), Some(ORIGIN));
    (run, pool, id)
}

fn car(run: &Run, id: u32) -> Vehicle {
    run.vehicle(id).copied().expect("deployed hull")
}

fn step(run: &mut Run, pool: &mut MotorPool, goal: [f64; 2], quiet: bool) {
    run.t += DT;
    run.advance_motors(DT);
    if !quiet {
        for team in &mut pool.teams {
            if !team.disabled && team.watch.destination().is_none() {
                team.issue(Order::Escort { convoy: true, deadline: run.t + 60., wait: None }, goal);
            }
        }
    }
    pool.tick(run, DT, quiet);
    run.fly_rounds(DT);
    run.works.noises.clear();
}

#[test]
fn a_commander_above_the_road_or_behind_a_wall_does_not_call_a_pickup_stop() {
    let half = Frame::Panther.size()[0];
    for above in [false, true] {
        let (mut run, mut pool, id) = deploy(Frame::Panther, false);
        if above {
            stand(&mut run, [half + 0.7, 0.]);
            run.player.motion.height = 6.;
            run.player.y += 6.;
        } else {
            run.land = scene(&[(0, [half + 1., 0., 0.], [0.2, 3., 4.], 0.)]).land;
            stand(&mut run, [half + 2., 0.]);
        }
        assert!(!run.work_door(true, DT));
        for _ in 0..360 {
            step(&mut run, &mut pool, GATE, false);
        }
        assert!(car(&run, id).z < -5.);
    }
}

#[test]
fn squad_riders_keep_the_panther_during_a_driver_handoff() {
    let (mut run, mut pool, id) = deploy(Frame::Panther, false);
    let words = [2_i32, 17, 100, 1, 0, 0, 0, 0, -62000, 1, 2, 0, -40000, 1, 0, -40000, 1, 0, 62000, 0, 0, 0];
    let order: alloc::vec::Vec<_> = words.into_iter().flat_map(i32::to_le_bytes).collect();
    let mission = crate::operation::Operation::read(&order, run.land.as_deref_mut().expect("land")).expect("orders");
    run.operation = Some(alloc::boxed::Box::new(mission));
    stand(&mut run, [Frame::Panther.size()[0] + 0.7, 0.]);
    let kit = crate::armory::Loadout::new(Gun::Jovian, 0, 0).expect("kit");
    run.muster(&crate::squad::Kits { mates: alloc::vec![kit], ..Default::default() });
    for _ in 0..480 {
        if !run.riding() {
            run.work_door(true, DT);
        }
        run.tick_squad(false, DT);
        step(&mut run, &mut pool, ORIGIN, false);
        if run.riders().next().is_some() {
            break;
        }
    }
    assert!(run.riders().any(|(_, car, _)| car == id));
    run.leave_gun();
    run.tick_squad(false, DT);
    step(&mut run, &mut pool, GATE, false);
    assert!(pool.teams[0].occupied);
    stand(&mut run, [-60., 60.]);
    run.tick_squad(false, DT);
    step(&mut run, &mut pool, GATE, false);
    assert!(!pool.teams[0].occupied);
}

#[test]
fn real_drivetrains_pause_then_cross_open_ground_without_warping() {
    for frame in FRAMES {
        let (mut run, mut pool, id) = deploy(frame, false);
        let own = car(&run, id);
        assert!(own.fielded && own.running && own.roam.is_some());
        assert_eq!(own.side, Some(Gun::Jovian));
        for _ in 0..180 {
            step(&mut run, &mut pool, GATE, true);
        }
        assert!(apart(ORIGIN, pool.pos(&run, id).expect("still parked")) < 0.2);
        let mut last = ORIGIN;
        for _ in 0..420 {
            step(&mut run, &mut pool, GATE, false);
            let next = pool.pos(&run, id).expect("still driving");
            assert!(apart(next, last) < 0.8, "{frame:?} jumped to {next:?} from {last:?}");
            last = next;
        }
        assert!(last[1] < -20., "{frame:?} stuck at {last:?}");
    }
}

#[test]
fn fire_follows_a_warning_and_spends_real_rounds_without_squad_credit() {
    for frame in FRAMES {
        let (mut run, mut pool, id) = deploy(frame, false);
        let target = run.spawn(Kind::Husk, 0., -27., 0.);
        let tally = (run.kills, run.chain, run.last_kill);
        let stock = car(&run, id).rounds()[0];
        for _ in 0..240 {
            step(&mut run, &mut pool, ORIGIN, true);
        }
        assert_eq!(car(&run, id).rounds()[0], stock);
        let mut warned = false;
        for _ in 0..600 {
            step(&mut run, &mut pool, ORIGIN, false);
            warned |= pool.teams[0].crew.duty == Duty::Warn;
            if car(&run, id).turret.fired.is_some() {
                assert!(warned, "no tell before {frame:?} fire");
            }
            if run.host[target].hp <= 0. {
                break;
            }
        }
        let own = car(&run, id);
        assert!(own.rounds()[0] < stock, "no {frame:?} fire");
        assert!(run.host[target].hp <= 0., "{frame:?} missed with {:?}", own.turret);
        assert_eq!(tally, (run.kills, run.chain, run.last_kill));
        if frame == Frame::Panther {
            assert!((own.turret.mark[2] + 27.).abs() < 1.);
        }
    }
}

#[test]
fn the_gunner_respects_walls_and_takes_the_finger_off_the_trigger_near_a_commander() {
    let mut run = scene(&[(0, [0., 0., -18.], [14., 6., 1.], 0.)]);
    let mut pool = MotorPool::default();
    let id = pool.deploy(&mut run, Frame::Panther, Gun::Jovian, [ORIGIN, GATE], |_| true, false).expect("clear apron");
    let target = run.spawn(Kind::Husk, 0., -25., 0.);
    assert_eq!(sightline(&run, &car(&run, id), target, false), None);
    for _ in 0..360 {
        step(&mut run, &mut pool, ORIGIN, false);
    }
    assert_eq!(car(&run, id).turret.fired, None);
    let (mut run, mut pool, id) = deploy(Frame::Meerkat, false);
    run.spawn(Kind::Husk, 0., -25., 0.);
    for _ in 0..180 {
        step(&mut run, &mut pool, ORIGIN, false);
        if pool.teams[0].crew.duty == Duty::Warn {
            break;
        }
    }
    assert_eq!(pool.teams[0].crew.duty, Duty::Warn);
    stand(&mut run, [4., -25.]);
    for _ in 0..360 {
        step(&mut run, &mut pool, ORIGIN, false);
    }
    assert_eq!(car(&run, id).turret.fired, None);
}

#[test]
fn recovery_preserves_the_original_hull_and_stock_and_only_lasts_while_it_is_live() {
    let (mut run, mut pool, id) = deploy(Frame::Meerkat, true);
    let own = car(&run, id);
    stand(&mut run, [own.frame.size()[0] + 0.7, 0.]);
    for _ in 0..180 {
        step(&mut run, &mut pool, GATE, false);
    }
    assert!(!run.work_door(true, DT));
    assert!(!pool.recovered(&run, id));
    assert_eq!(pool.disabled(&run), None);
    assert!(pool.restart(&mut run, id));
    assert!(!pool.restart(&mut run, id));
    assert!(pool.recovered(&run, id));
    assert_eq!(car(&run, id).rounds(), own.rounds());
    assert_eq!(car(&run, id).hp, own.full * RESTART);
    run.car(id).expect("vehicle").hp = own.full * 0.17;
    step(&mut run, &mut pool, GATE, false);
    assert_eq!(pool.disabled(&run), Some(id));
    assert_eq!(pool.disabled(&run), None);
    assert!(!pool.recovered(&run, id));
    assert!(!car(&run, id).running);
    run.car(id).expect("vehicle").hp = own.full * RESTART;
    step(&mut run, &mut pool, GATE, false);
    assert!(pool.recovered(&run, id));
    run.batter_hull(id, own.full, [4., 0.], false);
    step(&mut run, &mut pool, GATE, false);
    assert_eq!(pool.pos(&run, id), None);
    assert!(!pool.recovered(&run, id));
    assert!(!pool.restart(&mut run, id));
    run.t += BURNS + 1.;
    step(&mut run, &mut pool, GATE, false);
    assert!(run.vehicles.is_empty() && !pool.active());
}

#[test]
fn the_player_alone_drives_after_boarding_and_the_crew_retakes_control_on_dismount() {
    for frame in FRAMES {
        let (mut run, mut pool, id) = deploy(frame, false);
        let own = car(&run, id);
        stand(&mut run, [frame.size()[0] + 0.7, 0.]);
        for _ in 0..160 {
            step(&mut run, &mut pool, GATE, false);
        }
        for _ in 0..120 {
            run.work_door(true, DT);
            if run.riding() {
                break;
            }
        }
        assert!(run.riding(), "could not board {frame:?}");
        run.car(id).expect("vehicle").hp = own.full * 0.17;
        for _ in 0..120 {
            run.man(&Held { z: 1., ..Held::default() }, DT);
            let before = car(&run, id);
            step(&mut run, &mut pool, GATE, false);
            let after = car(&run, id);
            assert!(after.running);
            assert_eq!([after.x, after.y, after.z], [before.x, before.y, before.z]);
        }
        assert!(car(&run, id).z < -1., "stationary {frame:?}");
        assert_eq!(pool.disabled(&run), None);
        run.car(id).expect("vehicle").hp = own.full;
        run.leave_gun();
        stand(&mut run, [-60., 60.]);
        let last = car(&run, id).z;
        for _ in 0..360 {
            step(&mut run, &mut pool, GATE, false);
        }
        assert!(car(&run, id).z < last - 10., "crew did not retake the {frame:?}");
    }
}

#[test]
fn hostile_claws_have_a_cooldown_and_repairs_cannot_reach_across_a_wall_or_storey() {
    let (mut run, mut pool, id) = deploy(Frame::Panther, false);
    let own = car(&run, id);
    let at = [own.frame.size()[0] + 0.75, 0.];
    let target = run.spawn(Kind::Husk, at[0], at[1], 0.);
    let mut attacker = run.host.remove(target);
    attacker.cool = 0.;
    assert!(run.bite_vehicle(&mut attacker, id));
    assert_eq!(attacker.status, Status::Attack);
    assert_eq!(car(&run, id).hp, own.full);
    attacker.age = 0.36;
    assert!(run.bite_vehicle(&mut attacker, id));
    let left = car(&run, id).hp;
    assert!(left < own.full);
    attacker.age = 0.65;
    run.bite_vehicle(&mut attacker, id);
    assert!(attacker.cool > 0.);
    attacker.cool = 0.;
    run.bite_vehicle(&mut attacker, id);
    attacker.age = 0.38;
    attacker.x += 5.;
    run.bite_vehicle(&mut attacker, id);
    assert_eq!(car(&run, id).hp, left);
    step(&mut run, &mut pool, ORIGIN, true);
    run.tool = Some(Carried::new(1));
    stand(&mut run, at);
    assert_eq!(run.mendable(), Some(id));
    run.player.motion.height = 4.;
    assert_eq!(run.mendable(), None);
    let mut other = scene(&[(0, [at[0], 0., 0.], [0.3, 4., 12.], 0.)]);
    other.vehicles.push(car(&run, id));
    other.tool = Some(Carried::new(1));
    stand(&mut other, [at[0] + 0.85, 0.]);
    assert_eq!(other.mendable(), None);
}

#[test]
fn a_friendly_section_steps_out_of_the_lane_and_clears_a_new_arrival() {
    let (mut run, pool, id) = deploy(Frame::Meerkat, false);
    let index = run.spawn(Kind::Soldier, 0., 0., 0.);
    let mut section = [run.host.remove(index)];
    pool.clear_line(&run, &mut section, DT);
    let own = car(&run, id);
    assert!(!own.covers(section[0].x, section[0].z, ELBOW));
    let ahead = -own.frame.size()[2] - 3.;
    section[0].x = 0.;
    section[0].z = ahead;
    run.car(id).expect("vehicle").motion.speed = 10.;
    pool.clear_line(&run, &mut section, DT);
    assert!((0.01..0.1).contains(&section[0].x));
    assert_eq!(section[0].z, ahead);
}

#[test]
fn a_section_at_the_foot_of_a_hill_steps_clear_of_what_comes_down_it() {
    let slope = 35_f64.to_radians();
    for frame in FRAMES {
        // With its middle over their heads and its nose at them, and as it comes off the slope before them.
        for (back, before) in [(frame.size()[2] + 3., 1.), (2.5, 4.)] {
            let mut run = over(&|_, z| max(0., -z) * libm::tan(slope), &[]);
            let mut own = Vehicle::new(1, frame, None, [0., back * libm::tan(slope), -back], PI);
            (own.motion.pitch, own.motion.speed) = (-slope, 10.);
            run.vehicles.push(own);
            let index = run.spawn(Kind::Soldier, 0., before, 0.);
            let mut section = [run.host.remove(index)];
            MotorPool::default().clear_line(&run, &mut section, DT);
            assert_ne!(section[0].x, 0., "{frame:?} {back} m up and somebody {before} m from its foot");
        }
    }
}

#[test]
fn the_survey_issues_real_variant_guns_and_the_gunner_respects_their_blast() {
    for (serial, arms) in
        [(1, Arms::Autocannon), (2, Arms::Launcher), (1, Arms::Repeater), (2, Arms::Siege), (3, Arms::Salvo)]
    {
        let mut run = scene(&[]);
        let mut pool = MotorPool::default().issued(serial);
        let id = pool.deploy(&mut run, arms.frame(), Gun::Jovian, [ORIGIN, GATE], |_| true, false).expect("apron");
        let target = run.spawn(Kind::Husk, 0., -27., 0.);
        let own = car(&run, id);
        assert_eq!(own.arms(), Some(arms));
        assert_eq!(own.rounds(), [arms.stock(1); 2]);
        if arms.splash() > 0. {
            stand(&mut run, [3., -27.]);
            assert_eq!(sightline(&run, &own, target, false), None);
            stand(&mut run, [-60., 60.]);
        }
        for _ in 0..600 {
            step(&mut run, &mut pool, ORIGIN, false);
            if run.host[target].hp <= 0. {
                break;
            }
        }
        assert!(car(&run, id).rounds()[0] < arms.stock(1), "{arms:?} never fired");
        assert!(run.host[target].hp <= 0., "{arms:?} missed");
    }
}

#[test]
fn a_recovered_supply_panther_cannot_fire_its_cargo() {
    let mut run = scene(&[]);
    let mut pool = MotorPool::default().issued(1);
    let id = pool.deploy(&mut run, Frame::Panther, Gun::Jovian, [ORIGIN, GATE], |_| true, true).expect("apron");
    assert!(pool.restart(&mut run, id));
    assert_eq!(car(&run, id).arms(), Some(Arms::Rack));
    run.spawn(Kind::Husk, 0., -27., 0.);
    for _ in 0..300 {
        step(&mut run, &mut pool, ORIGIN, false);
        assert_ne!(pool.teams[0].crew.duty, Duty::Warn);
    }
    assert_eq!(car(&run, id).rounds(), [8, 8]);
}

#[test]
fn three_minutes_without_a_report_leave_every_unoccupied_hull_parked() {
    for frame in FRAMES {
        let (mut run, mut pool, id) = deploy(frame, false);
        for step in 0..(180. / DT) as usize {
            run.t += DT;
            if step % 15 == 0 {
                assert_eq!(pool.orders(&run, None, None, false), None);
            }
            pool.tick(&mut run, DT, false);
        }
        assert!(apart(ORIGIN, pool.pos(&run, id).expect("hull")) < 0.25, "{frame:?}");
        assert!(pool.teams[0].watch.destination().is_none());
        assert!(run.works.noises.is_empty());
    }
}

#[test]
fn one_mastiff_answers_a_sighting_then_releases_it_and_returns_to_its_own_post() {
    let (mut run, mut pool, id) = deploy(Frame::Mastiff, false);
    pool.deploy(&mut run, Frame::Meerkat, Gun::Jovian, [[16., 0.], GATE], |_| true, false).expect("second crew");
    assert_eq!(pool.orders(&run, None, Some((ORIGIN, [0., -60.])), false), None, "outside leash");
    let alert = (ORIGIN, [0., -44.]);
    assert!(pool.orders(&run, None, Some(alert), false).is_some());
    assert_eq!(pool.teams[0].watch.destination(), Some(alert.1));
    assert_eq!(pool.teams[1].watch.destination(), None);
    for _ in 0..(4.75 / DT) as usize {
        run.t += DT;
        pool.tick(&mut run, DT, false);
    }
    assert!(car(&run, id).z < -3.);
    pool.orders(&run, None, None, false);
    assert_eq!(pool.teams[0].watch.destination(), Some(alert.1));
    run.t += 0.5;
    pool.orders(&run, None, None, false);
    assert_eq!(pool.teams[0].watch.destination(), Some(ORIGIN));
    for step in 0..(20. / DT) as usize {
        run.t += DT;
        if step % 15 == 0 {
            pool.orders(&run, None, None, false);
        }
        pool.tick(&mut run, DT, false);
    }
    assert_eq!(pool.teams[0].watch.destination(), None);
    assert!(apart(ORIGIN, pool.pos(&run, id).expect("returned")) < 19.);
}

#[test]
fn circling_cannot_renew_a_failed_order_or_trigger_another_for_sixty_seconds() {
    let (mut run, mut pool, id) = deploy(Frame::Mastiff, false);
    let goal = [0., -44.];
    let alert = Some((ORIGIN, goal));
    pool.orders(&run, None, alert, false);
    let mut blocked = false;
    for n in 0..(19. / DT) as usize {
        run.t += DT;
        // A loop that travels 20 m between samples without gaining ground.
        let hull = run.car(id).expect("circling");
        hull.x = if n % 2 == 0 { 10. } else { -10. };
        hull.z = 0.;
        pool.tick(&mut run, DT, false);
        if n % 15 == 0
            && let Some(text) = pool.orders(&run, None, alert, false)
        {
            assert_eq!(text, "Route blocked. Crew holding position");
            assert!(run.t > 12.);
            blocked = true;
            break;
        }
    }
    assert!(blocked);
    run.t += 59.;
    pool.orders(&run, None, alert, false);
    assert_eq!(pool.teams[0].watch.destination(), None);
    run.t += 2.;
    pool.orders(&run, None, alert, false);
    assert_eq!(pool.teams[0].watch.destination(), Some(ORIGIN));
}

#[test]
fn empty_ammunition_ends_an_active_intercept() {
    let (mut run, mut pool, id) = deploy(Frame::Mastiff, false);
    let alert = Some((ORIGIN, [0., -46.]));
    pool.orders(&run, None, alert, false);
    let car = run.car(id).expect("active");
    car.z = -28.;
    car.turret.spent = car.rounds()[0];
    pool.orders(&run, None, alert, false);
    assert_eq!(pool.teams[0].watch.destination(), Some(ORIGIN));
}

#[test]
fn boarding_on_the_order_tick_cannot_claim_an_incident_or_steal_an_escort() {
    let (mut run, mut pool, id) = deploy(Frame::Mastiff, false);
    run.take_gun(id);
    // The current driver has already boarded, but Team::step has not run yet.
    assert!(!pool.teams[0].occupied);
    let alert = Some((ORIGIN, [0., -44.]));
    assert_eq!(pool.orders(&run, None, alert, false), None);
    assert!(!pool.escort(&run, id, GATE));
    assert_eq!(pool.teams[0].watch.destination(), None);
    run.leave_gun();
    assert!(pool.orders(&run, None, alert, false).is_some());
}

#[test]
fn failure_of_the_return_road_does_not_restart_the_same_trip_every_minute() {
    let (mut run, mut pool, id) = deploy(Frame::Mastiff, false);
    let away = [0., -64.];
    run.car(id).expect("blocked").z = away[1];
    pool.teams[0].recall();
    pool.teams[0].failed(run.t, away);
    for _ in 0..5 {
        run.t += 61.;
        pool.orders(&run, None, Some((ORIGIN, [0., -40.])), false);
        assert_eq!(pool.teams[0].watch.destination(), None);
    }
}

#[test]
fn a_patrol_repaired_away_from_its_post_drives_home_and_answers_the_next_call() {
    let (mut run, mut pool, id) = deploy(Frame::Mastiff, false);
    let full = car(&run, id).full;
    run.car(id).expect("on patrol").z = ORIGIN[1] - 40.;
    run.car(id).expect("on patrol").hp = full * 0.17;
    step(&mut run, &mut pool, ORIGIN, true);
    assert_eq!(pool.disabled(&run), Some(id));
    run.car(id).expect("repaired").hp = full * RESTART;
    step(&mut run, &mut pool, ORIGIN, true);
    assert_eq!(pool.teams[0].watch.destination(), Some(ORIGIN));
    [run.car(id).expect("home").x, run.car(id).expect("home").z] = ORIGIN;
    let call = Some((ORIGIN, [ORIGIN[0], ORIGIN[1] - 40.]));
    pool.orders(&run, None, call, false);
    pool.orders(&run, None, call, false);
    assert!(matches!(pool.teams[0].watch.order, Order::Intercept { .. }), "{:?}", pool.teams[0].watch.order);
}

#[test]
fn an_unreachable_repair_job_cannot_send_the_crew_the_other_way() {
    let (mut run, mut pool, id) = deploy(Frame::Panther, true);
    assert!(pool.restart(&mut run, id));
    // A clear approach to a different station is already surveyed.
    let roads = MotorPool::with_roads(run.land.as_deref().expect("land"), core::iter::once(GATE));
    pool.roads = roads.roads;
    assert!(!pool.escort(&run, id, [0., 180.]));
    assert_eq!(pool.teams[0].watch.destination(), None);
    assert!(pool.escort(&run, id, GATE));
    assert_eq!(pool.teams[0].watch.destination(), Some(GATE));
}
