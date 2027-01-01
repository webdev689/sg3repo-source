//! Exercise real orders on the mission test field. The clock skips only intervals where the same
//! soldier stays put, so a missing warning, an interrupted job or double payment cannot go unnoticed.
use super::*;
use crate::conquest::Post;
use crate::conquest::tests::{LANDING, POSTS, begun, change, conquest};
use crate::rank::Class;
use alloc::{format, vec};

fn ready_field() -> Run {
    let mut run = begun();
    change(&mut run, |fight, run| {
        fight.t = 20.;
        run.t = 20.;
        fight.theater.enabled = true;
        fight.theater.roles = vec![0, 1, 2, 3, 6];
        fight.friends.truncate(1);
        run.host.truncate(1);
        for foe in fight.friends.iter_mut().chain(&mut run.host) {
            foe.t = 1.;
            foe.hurt = 0.;
            foe.status = Status::Idle;
            foe.rifle.as_mut().unwrap().class = Class::Light;
        }
        fight.friends[0].x = LANDING[0];
        fight.friends[0].z = LANDING[1];
        fight.friends[0].lift = run.soil(LANDING[0], LANDING[1]);
        run.host[0].x = -200.;
        run.host[0].z = -200.;
        run.host[0].lift = run.soil(-200., -200.);
    });
    run
}

fn car(run: &mut Run, frame: Frame, side: Side, at: Point) -> u32 {
    run.n += 1;
    let mut hull = Vehicle::new(run.n, frame, None, floor(run, at), 0.);
    hull.hostile = side == Side::Theirs;
    hull.fielded = true;
    run.vehicles.push(hull);
    hull.id
}

#[test]
fn only_a_secure_pickup_can_carry_a_section_and_a_wreck_accounts_for_it_once() {
    let mut run = ready_field();
    let id = car(&mut run, Frame::Panther, Side::Ours, POSTS[0].0);
    change(&mut run, |fight, run| {
        let side = Side::Ours;
        let before = fight.armies[0].strength;
        fight.posts[0].near[1] = 1.;
        assert_eq!(fight.embark(run, side, 0, 3), 0);
        fight.posts[0].near[1] = 0.;
        assert_eq!(fight.embark(run, side, 0, 3), 3);
        assert_eq!(fight.embarked(side), 3);
        assert_eq!(fight.embark(run, side, 1, 2), 0);
        assert!(fight.delivery_to(id).is_some());
        run.car(id).unwrap().hp = 0.;
        fight.freight(run);
        fight.freight(run);
        assert_eq!(fight.armies[0].strength, before - 3.);
        assert_eq!(fight.embarked(side), 0);
        assert_eq!(fight.friends.len(), 1);
    });
}

#[test]
fn riders_escape_a_damaged_panther_without_materialising_inside_its_hull() {
    let mut run = ready_field();
    let id = car(&mut run, Frame::Panther, Side::Ours, POSTS[0].0);
    change(&mut run, |fight, run| {
        assert_eq!(fight.embark(run, Side::Ours, 0, 2), 2);
        fight.freight(run);
        assert_eq!(fight.friends.len(), 1);
        run.car(id).unwrap().hp *= 0.4;
        for _ in 0..8 {
            fight.freight(run);
            fight.t += 0.5;
        }
        assert_eq!(fight.friends.len(), 3);
        assert_eq!(fight.embarked(Side::Ours), 0);
        for foe in &fight.friends[1..] {
            assert!(run.vehicle(id).unwrap().gap(foe.x, foe.z) > 0.);
        }
    });
}

#[test]
fn a_convoy_must_arrive_and_unload_without_interruption_to_pay_tickets() {
    for rack in [false, true] {
        unload_supply(rack);
    }
}

fn unload_supply(rack: bool) {
    let mut run = ready_field();
    let id = car(&mut run, Frame::Panther, Side::Ours, POSTS[0].0);
    if rack {
        run.car(id).unwrap().field_arms = Some(crate::vehicle::arms::Arms::Rack);
    }
    change(&mut run, |fight, run| {
        fight.t = 31.;
        fight.armies[0].strength = 50.;
        fight.posts[1] = Post::new(POSTS[1].0, Some(Side::Ours));
        fight.freight(run);
        let post = fight.delivery_to(id).expect("a convoy");
        assert_ne!(post, 0);
        let [x, z] = fight.posts[post].at;
        let hull = run.car(id).unwrap();
        (hull.x, hull.z) = (x, z);
        fight.freight(run);
        fight.t += 2.;
        fight.posts[post].near[1] = 1.;
        fight.freight(run);
        fight.t += 2.;
        fight.posts[post].near[1] = 0.;
        fight.freight(run);
        assert_eq!(fight.armies[0].strength, 50.);
        assert_eq!(run.vehicle(id).unwrap().turret.spent, 0);
        fight.t += 3.;
        fight.freight(run);
        fight.freight(run);
        assert_eq!(fight.armies[0].strength, 55.);
        assert_eq!(fight.combined.deliveries, [1, 0]);
        assert_eq!(run.vehicle(id).unwrap().turret.spent, u32::from(rack));
    });
}

#[test]
fn a_suppressed_engineer_drops_his_tools_and_must_begin_again() {
    let mut run = ready_field();
    change(&mut run, |fight, run| {
        fight.posts[0] = Post::new([1.5, 330.], Some(Side::Ours));
        fight.theater.damaged = 1;
        assert!(!fight.controls(Side::Ours, 0));
        let check = |fight: &mut Conquest, run: &mut Run, seconds: f64| {
            fight.t += seconds;
            fight.field_work(run, Side::Ours);
        };
        check(fight, run, 0.);
        check(fight, run, 1.);
        assert!(fight.work_site(fight.friends[0].id).is_some());
        let at = [0., run.soil(0., 330.) + 1., 330.];
        fight.pin(run, Side::Theirs, at, 5., 1.);
        check(fight, run, 4.);
        assert!(fight.work_site(fight.friends[0].id).is_none());
        fight.friends[0].rifle.as_mut().unwrap().suppressed = 0.;
        check(fight, run, 2.);
        check(fight, run, 1.);
        assert_eq!(fight.theater.damaged, 1);
        check(fight, run, 5.);
        assert!(fight.controls(Side::Ours, 0));
        assert_eq!(fight.combined.repairs, [1, 0]);
    });
}

#[test]
fn a_broken_crossing_diverts_vehicles_and_infantry_until_the_engineer_clears_it() {
    let mut run = ready_field();
    change(&mut run, |fight, run| {
        fight.theater.scars = 1 << 19;
        fight.crossings[0].at = [1.5, 330.];
        fight.survey(run);
        let here = [-1., 330.];
        let end = [4., 330.];
        assert!(fight.bridge_blocked());
        assert_eq!(fight.lane_hazard(here, end), Some([1.5, 330.]));
        assert!(!fight.field_clear(run, [-6., 330.], [1.5, 330.], run.soil(1.5, 330.)));
        for step in [0., 1., 6.] {
            fight.t += step;
            fight.field_work(run, Side::Ours);
        }
        assert!(!fight.bridge_blocked());
        assert!(fight.crossing_repaired());
        assert!(fight.field_clear(run, [-6., 330.], [1.5, 330.], run.soil(1.5, 330.)));
        assert_eq!(fight.lane_hazard(here, end), None);
    });
}

#[test]
fn welding_preserves_ammunition_and_salvage_does_not_revive_the_vehicle() {
    let mut run = ready_field();
    let id = car(&mut run, Frame::Panther, Side::Ours, [0., 326.6]);
    change(&mut run, |fight, run| {
        let hull = run.car(id).unwrap();
        hull.turret.spent = 12;
        hull.hp *= 0.2;
        for step in [0., 1., 4.] {
            fight.t += step;
            fight.field_work(run, Side::Ours);
        }
        let hull = run.car(id).unwrap();
        assert!(hull.hp > 0.6 * hull.full);
        assert_eq!(hull.turret.spent, 12);
        hull.hp = 0.;
        hull.wrecked = Some(1.);
        for step in [6., 1., 4.] {
            fight.t += step;
            fight.field_work(run, Side::Ours);
        }
        assert!(run.vehicle(id).is_none());
        assert_eq!(fight.combined.salvage, [1, 0]);
    });
}

#[test]
fn smoke_denies_rifle_aim_on_both_sides_but_does_not_stop_blind_fire() {
    let mut run = ready_field();
    let at = floor(&run, LANDING);
    let from = [-3., at[1] + 1.5, 330.];
    let to = [3., at[1] + 1.5, 330.];
    assert!(run.rifle_sight(from, to));
    change(&mut run, |fight, _| fight.wreck_smoke(91, Side::Ours, at));
    assert!(conquest(&run).obscured(from, to));
    assert!(!run.rifle_sight(from, to));
    assert!(!run.smoke_between([0., at[1] + 10., 330.], [8., at[1] + 10., 330.]));
    assert!(run.shoot_cover(from, [1., 0., 0.], 6., 1).is_none());
    change(&mut run, |fight, run| {
        fight.t += 17.;
        fight.combined_acts(run);
    });
    assert!(run.rifle_sight(from, to));
}

#[test]
fn a_rocket_warning_is_cancelled_when_the_target_changes_hands() {
    let mut run = ready_field();
    let id = car(&mut run, Frame::Panther, Side::Theirs, [0., 322.5]);
    change(&mut run, |fight, run| {
        let gunner = fight.friends[0].id;
        let before = run.vehicle(id).unwrap().hp;
        fight.specialists(run, Side::Ours);
        assert!(fight.handling_gun(gunner));
        run.car(id).unwrap().hostile = false;
        fight.t += 1.7;
        fight.specialists(run, Side::Ours);
        assert!(!fight.handling_gun(gunner));
        assert_eq!(run.vehicle(id).unwrap().hp, before);
    });
}

#[test]
fn a_moving_vehicle_can_escape_a_rocket_and_a_stationary_one_is_hit() {
    let mut run = ready_field();
    let id = car(&mut run, Frame::Panther, Side::Theirs, [0., 322.5]);
    change(&mut run, |fight, run| {
        let gunner = fight.friends[0].id;
        let before = run.vehicle(id).unwrap().hp;
        fight.specialists(run, Side::Ours);
        assert!(fight.handling_gun(gunner));
        fight.t += 1.4;
        fight.specialists(run, Side::Ours);
        run.car(id).unwrap().x += 8.;
        fight.t += 0.3;
        fight.specialists(run, Side::Ours);
        assert_eq!(run.vehicle(id).unwrap().hp, before);
        run.car(id).unwrap().x = 0.;
        for dt in [1., 7., 1.7] {
            fight.t += dt;
            fight.specialists(run, Side::Ours);
        }
        assert!(run.vehicle(id).unwrap().hp < before);
    });
}

#[test]
fn the_howitzer_requires_a_recent_contact_and_spends_an_actual_round() {
    let mut run = ready_field();
    let id = car(&mut run, Frame::Meerkat, Side::Ours, [0., 240.]);
    change(&mut run, |fight, run| {
        fight.specialists(run, Side::Ours);
        assert!(!fight.handling_gun(id));
        fight.friends[0].march.as_mut().unwrap().report = Some((LANDING, run.t));
        fight.t += 1.;
        fight.specialists(run, Side::Ours);
        assert!(fight.handling_gun(id));
        assert!(fight.armour.shells.is_empty());
        fight.t += 3.1;
        fight.specialists(run, Side::Ours);
        assert_eq!(fight.armour.shells.len(), 1);
        assert_eq!(run.vehicle(id).unwrap().turret.spent, 1);
    });
}

#[test]
fn shooting_down_a_gunship_cancels_the_remaining_strafe() {
    let mut run = ready_field();
    let id = car(&mut run, Frame::Panther, Side::Theirs, [8., 330.]);
    change(&mut run, |fight, run| {
        fight.friends[0].march.as_mut().unwrap().report = Some((LANDING, run.t));
        fight.air_support(run, Side::Ours);
        assert!(fight.combined.flights[0].is_some());
        for _ in 0..40 {
            fight.t += 0.1;
            run.t += 0.1;
            run.car(id).unwrap().cycle(0.1);
            fight.specialists(run, Side::Theirs);
            fight.strafe(run, Side::Ours);
        }
        assert!(run.vehicle(id).unwrap().turret.spent >= 3);
        assert!(fight.combined.flights[0].is_none());
    });
}

fn field_with_barrier() -> Run {
    let mut run = ready_field();
    change(&mut run, |fight, run| {
        fight.posts[0] = Post::new([0., 336.], Some(Side::Ours));
        fight.posts[1] = Post::new([0., 260.], None);
        fight.friends[0].z = 331.5;
        fight.friends[0].lift = run.soil(0., 331.5);
        for step in [0., 1., 3.] {
            fight.t += step;
            fight.field_work(run, Side::Ours);
        }
        assert_eq!(fight.combined.barriers.len(), 1);
    });
    run
}

#[test]
fn a_deployed_wall_blocks_low_rounds_until_broken_and_can_be_flanked() {
    let mut run = field_with_barrier();
    let body = [0., run.soil(0., 330.) + 1., 331.];
    assert!(conquest(&run).parapet([0., body[1], 327.], body).is_some());
    assert!(conquest(&run).parapet([5., body[1], 331.], body).is_none());
    let low = [0., run.soil(0., 330.) + 0.6, 328.];
    let high = [0., low[1] + 1., 328.];
    let ray = [0., 0., 1.];
    assert!(run.barrier_hit(high, ray, 4.).is_none());
    assert!(run.shoot_cover(low, ray, 4., 0).is_some());
    for _ in 0..9 {
        assert!(run.shoot_cover(low, ray, 4., 1).is_some());
    }
    assert!(run.barrier_hit(low, ray, 4.).is_none());
}

#[test]
fn a_drill_cannot_work_through_a_deployed_wall_until_it_breaks() {
    let mut run = field_with_barrier();
    let floor = run.soil(0., 330.);
    let low = [0., floor + 0.6, 328.];
    let ray = [0., 0., 1.];
    let (_, far) = run.barrier_hit(low, ray, 4.).unwrap();
    let wall = low[2] + far;
    let id = car(&mut run, Frame::Mastiff, Side::Ours, [0., wall + 2.3]);
    run.car(id).unwrap().hp *= 0.5;
    run.tool = Some(crate::repairs::Carried::new(0));
    (run.player.x, run.player.y, run.player.z) = (0., floor + 0.85, wall - 0.8);
    run.player.motion.height = floor;
    assert_eq!(run.mendable(), None);
    for _ in 0..9 {
        run.shoot_cover(low, ray, 4., 1).unwrap();
    }
    assert_eq!(run.mendable(), Some(id));
}

#[test]
fn field_cover_stops_low_player_and_crew_rounds_but_not_high_or_short_shots() {
    let mut run = field_with_barrier();
    let low = [0., run.soil(0., 330.) + 0.6, 328.];
    let high = [0., low[1] + 1., 328.];
    let ray = [0., 0., 1.];
    let (_, far) = run.barrier_hit(low, ray, 4.).unwrap();
    let mut panther = Vehicle::new(999, Frame::Panther, None, [0.; 3], core::f64::consts::PI);
    let muzzle = panther.muzzle();
    panther.x = low[0] - muzzle[0];
    panther.z = low[2] - muzzle[2];
    panther.y = high[1] - muzzle[1];
    assert!(!run.roof_round(&panther, ray, 4.).impact);
    panther.y = low[1] - muzzle[1];
    let trace = run.roof_round(&panther, ray, 4.);
    assert!(trace.impact && (trace.z - low[2] - far).abs() < 1e-6);
    change(&mut run, |fight, run| {
        let line = [0., 0., 4.];
        assert_eq!(fight.field_round(run, None, high, line, 2), (1., None));
        assert_eq!(fight.field_round(run, None, low, [0., 0., far * 0.5], 2), (1., None));
        assert_eq!(fight.field_round(run, None, low, line, 0), (far / 4., None));
        for _ in 0..4 {
            assert_eq!(fight.field_round(run, None, low, line, 2), (far / 4., None));
        }
        assert_eq!(fight.field_round(run, None, low, line, 2), (1., None));
    });
}

#[test]
fn moving_crew_and_pilot_rounds_hit_the_wall_only_at_its_actual_height() {
    use crate::vehicle::arms::{Arms, Trigger};
    use crate::vehicle::roam::Roam;

    for (frame, arms, by, force) in [
        (Frame::Mastiff, Arms::Machine, Trigger::Crew(Side::Theirs), 2),
        (Frame::Mastiff, Arms::Repeater, Trigger::Pilot(0), 2),
        (Frame::Mastiff, Arms::Siege, Trigger::Pilot(0), 4),
        (Frame::Mastiff, Arms::Salvo, Trigger::Pilot(0), 4),
        (Frame::Meerkat, Arms::Autocannon, Trigger::Pilot(0), 2),
        (Frame::Meerkat, Arms::Cannon, Trigger::Pilot(0), 4),
        (Frame::Meerkat, Arms::Launcher, Trigger::Pilot(0), 4),
    ] {
        let mut run = field_with_barrier();
        crate::conquest::tests::stand(&mut run, [42., 330.]);
        change(&mut run, |fight, _| fight.friends.clear());
        let mut hull = Vehicle::new(999, frame, None, [0.; 3], core::f64::consts::PI);
        hull.roam = Some(Roam::new(arms, 0));
        let low = [0., run.soil(0., 330.) + 0.6, 328.];
        let ray = [0., 0., 1.];
        let (_, far) = run.barrier_hit(low, ray, 4.).unwrap();
        let muzzle = hull.muzzle();
        hull.x = low[0] - muzzle[0];
        hull.z = low[2] - muzzle[2];
        for high in [true, false] {
            hull.y = low[1] - muzzle[1] + if high { 1. } else { 0. };
            if !high {
                let predicted = run.falls_on(&hull).unwrap();
                assert!((predicted[2] - low[2] - far).abs() < 1e-5, "{arms:?}");
            }
            if let Trigger::Crew(side) = by {
                change(&mut run, |fight, run| {
                    fight.against(run, side, |run, fight| run.launch_round(&hull, by, Some(fight)));
                });
            } else {
                run.launch_round(&hull, by, None);
            }
            assert_eq!(run.works.rounds.len(), 1);
            run.fly_rounds(4. / arms.gun().speed);
            assert_eq!(run.works.rounds.is_empty(), !high, "{arms:?}");
            run.works.rounds.clear();
        }
        for _ in force..9 {
            assert!(run.shoot_cover(low, ray, 4., 1).is_some());
        }
        assert!(run.barrier_hit(low, ray, 4.).is_none(), "{arms:?}");
    }
}

#[test]
fn an_emplaced_gunner_warns_then_pins_the_approach() {
    let mut run = ready_field();
    change(&mut run, |fight, run| {
        fight.posts[0] = Post::new(LANDING, Some(Side::Ours));
        let ground = run.soil(0., 325.);
        let target = &mut run.host[0];
        (target.x, target.lift, target.z) = (0., ground, 325.);
        let before = target.hp;
        fight.specialists(run, Side::Ours);
        assert_eq!(run.host[0].hp, before);
        assert!(fight.handling_gun(fight.friends[0].id));
        fight.t += 1.25;
        fight.specialists(run, Side::Ours);
        assert!(run.host[0].hp < before);
        assert!(run.host[0].rifle.unwrap().suppressed > 1.);
    });
}

#[test]
fn old_orders_never_dispatch_specialists_or_smoke() {
    let mut run = begun();
    change(&mut run, |fight, run| {
        fight.t = 80.;
        fight.wreck_smoke(42, Side::Ours, floor(run, LANDING));
        fight.combined_acts(run);
        assert_eq!(*fight.combined, Combined::default());
    });
}

#[test]
fn crossing_beams_stop_hulls_on_the_road_but_do_not_block_a_lower_deck() {
    use crate::vehicle::crash::Ground;
    let mut run = ready_field();
    let id = car(&mut run, Frame::Panther, Side::Ours, LANDING);
    change(&mut run, |fight, run| {
        fight.theater.scars = 1 << 19;
        fight.crossings[0].at = LANDING;
        fight.survey(run);
        let it = run.vehicle(id).unwrap();
        let ground = Ground::about(run, it);
        assert!(ground.bump(it, None).is_none());
        let closure = fight.road_blockage(run, id);
        assert!(ground.with_closure(closure).bump(it, None).is_some());
        run.car(id).unwrap().y -= 5.;
        assert!(fight.road_blockage(run, id).is_none());
    });
}

/// One squadmate beside the player at a place, with nobody of either army on the field but those a test leaves.
fn accompanied(run: &mut Run, at: Point) {
    let kit = crate::armory::Loadout::new(crate::tables::Gun::Jovian, 0, 0).expect("kit");
    crate::conquest::tests::stand(run, at);
    run.player.motion.height = run.soil(at[0], at[1]);
    run.muster(&crate::squad::Kits { mates: vec![kit], ..Default::default() });
}

#[test]
fn a_squadmate_goes_round_a_barricade_and_a_closed_crossing_as_the_player_does() {
    for (bridge, x) in [false, true].into_iter().flat_map(|bridge| [-3., -1.5, 0., 1.5, 3.].map(|x| (bridge, x))) {
        let mut run = field_with_barrier();
        if bridge {
            change(&mut run, |fight, run| {
                fight.combined.barriers.clear();
                fight.theater.scars = 1 << 19;
                fight.crossings[0].at = LANDING;
                fight.survey(run);
            });
        }
        change(&mut run, |fight, run| {
            fight.friends.clear();
            run.host.clear();
        });
        accompanied(&mut run, [x, 340.]);
        crate::conquest::tests::stand(&mut run, [x, 318.]);
        run.player.motion.height = run.soil(x, 318.);
        let mut last = run.body(1).map(|body| [body.x, body.z]).expect("a squadmate");
        assert!(last[1] > 332., "the squadmate starts behind the wall: {last:?}");
        for _ in 0..60 * 20 {
            run.t += 1. / 60.;
            run.tick_squad(false, 1. / 60.);
            let body = run.body(1).expect("a squadmate");
            let here = [body.x, body.z];
            assert!(!run.crosses_works(last, here, run.soil(here[0], here[1])), "through the works at {here:?}");
            last = here;
        }
        assert!(last[1] < 326., "stuck behind the works at {last:?}");
    }
}

#[test]
fn a_squadmate_passes_a_barricade_that_stands_where_their_way_turns() {
    // The way west round a long wall turns at the barricade in front of its end.
    let mut ground = crate::conquest::tests::built(5, &[(0, [6.5, 11.5, 328.5], [14., 3.5, 0.5], 0.)]);
    ground.lead(LANDING[0], LANDING[1], 12.);
    let mut run = field_with_barrier();
    run.stand_on(ground);
    accompanied(&mut run, [3., 340.]);
    crate::conquest::tests::stand(&mut run, [3., 318.]);
    for _ in 0..60 * 20 {
        run.t += 1. / 60.;
        run.chart();
        run.tick_squad(false, 1. / 60.);
    }
    assert!(run.body(1).expect("a squadmate").z < 326., "stuck at the barricade");
}

#[test]
fn a_squadmate_holds_fire_on_whoever_wreck_smoke_hides() {
    for smoke in [true, false] {
        let mut run = ready_field();
        accompanied(&mut run, LANDING);
        change(&mut run, |fight, run| {
            fight.friends.clear();
            let (x, z) = (LANDING[0], LANDING[1] - 24.);
            (run.host[0].x, run.host[0].z, run.host[0].lift) = (x, z, run.soil(x, z));
            run.host[0].status = Status::Attack;
            if smoke {
                fight.wreck_smoke(42, Side::Theirs, floor(run, [x, z + 12.]));
            }
        });
        let before = run.host[0].hp;
        for _ in 0..60 * 6 {
            run.t += 1. / 60.;
            run.tick_squad(false, 1. / 60.);
        }
        assert_eq!(run.host[0].hp == before, smoke, "smoke {smoke}");
    }
}

#[test]
fn an_engineer_who_cannot_reach_a_job_in_time_tries_another_before_it() {
    let mut run = ready_field();
    change(&mut run, |fight, run| {
        fight.posts[0] = Post::new([8., 330.], Some(Side::Ours));
        fight.posts[1] = Post::new([-8., 330.], Some(Side::Ours));
        fight.theater.damaged = 0b11;
        let next = |fight: &mut Conquest, run: &mut Run, seconds: f64| {
            fight.t += seconds;
            fight.field_work(run, Side::Ours);
            fight.combined.jobs[0].map(|job| format!("{job:?}")).unwrap_or_default()
        };
        assert!(next(fight, run, 1.).contains("Restore(0)"));
        assert!(next(fight, run, 14.).is_empty(), "nobody walks here, so he runs out of time");
        assert!(next(fight, run, 1.).contains("Restore(1)"));
        assert!(next(fight, run, 14.).is_empty());
        assert!(next(fight, run, 1.).contains("Restore(0)"), "the first is open to him again");
    });
}

#[test]
fn an_end_on_approach_rounds_both_corners_and_a_long_step_cannot_cross_a_barricade() {
    let run = field_with_barrier();
    let fight = conquest(&run);
    let feet = run.soil(0., 330.);
    let mut here = [-3., 330.];
    let goal = [3., 330.];
    assert!(!fight.field_clear(&run, [0., 331.], [0., 329.], feet));
    assert!(!fight.field_clear(&run, here, goal, feet));
    for _ in 0..3 {
        let next = fight.field_detour(&run, here, goal, feet);
        assert!(fight.field_clear(&run, here, next, feet));
        here = next;
    }
    assert_eq!(here, goal);
}
