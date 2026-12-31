//! Drive the ordinary orders reader, terrain, soldier inputs and operation clock together.
use super::*;
use crate::Input;
use crate::conquest::tests::deployed;
use crate::events::Held;
use crate::land::ground::{self, Ground};
use crate::tick::DT;

pub(crate) fn map() -> Land {
    Land::read(&ground::bytes(&Ground {
        west: -225,
        north: -225,
        side: 451,
        height: &|_, _| 4.,
        flags: &|_, _| 0,
        sides: &[(0., 219.), (90., 219.), (180., 219.), (270., 219.)],
        solids: &[],
    }))
    .expect("open ground")
}
fn words(values: &[i32]) -> Vec<u8> {
    values.iter().flat_map(|n| n.to_le_bytes()).collect()
}
pub(crate) fn orders(hold: bool, level: i32, region: Option<i32>) -> Vec<u8> {
    let mut order = if hold {
        words(&[1, 17, 100, level, 0, 170000, 0, 0, 0, 0, -156000, 2, 0, -58000, 0, 0, 0, 58000, 3141593, 0, 0])
    } else {
        words(&[2, 17, 100, level, 0, 170000, 0, 0, -156000, 1, 2, 0, -68000, 1, 0, -68000, 1, 0, 62000, 0, 0, 0])
    };
    if let Some(region) = region {
        order.extend(words(&[0x4652_4e54, region, 1, 4, -96000, -30000, 75000, -95000, 90000, 64000, -90000, 74000]));
    }
    order
}

pub(super) fn play(hold: bool, level: i32, region: i32) -> Run {
    let mut run = deployed(&mut map(), &orders(hold, level, Some(region)));
    ticks(&mut run, 1.);
    run
}
fn ticks(run: &mut Run, seconds: f64) {
    for _ in 0..(seconds / DT) as usize {
        run.tick(&Input { held: Held::default(), look: None, acts: Vec::new() });
        let _ = run.drain();
    }
}
fn front(run: &Run) -> &Front {
    run.front.as_ref().expect("garrison")
}
pub(super) fn stand(run: &mut Run, [x, z]: Point) {
    run.reset_player(z, x);
    run.player.motion.height = run.grade(x, z);
    run.player.y += run.player.motion.height;
}
#[test]
fn legacy_order_and_invalid_extensions() {
    let mut land = map();
    assert!(deployed(&mut land, &orders(false, 1, None)).front.is_none());
    for parts in [
        &[0][..],
        &[0x4652_4e54, 5, 1, 0],
        &[0x4652_4e54, 2, -1, 0],
        &[0x4652_4e54, 0, 1, 5],
        &[0x4652_4e54, 0, 1, 1, 1],
        &[0x4652_4e54, 1, 1, 1, i32::MAX, 0],
    ] {
        assert!(Survey::read(&mut Reader(&words(parts)), 9).is_none());
    }
}
#[test]
fn regional_strength_and_guardian_are_bounded() {
    let held = play(false, 2, 0);
    let lost = play(false, 2, 3);
    assert_eq!(front(&held).base_count(), 3);
    assert_eq!(front(&lost).base_count(), 0);
    assert!(front(&lost).line().next().is_none() && lost.vehicles.is_empty());
    assert_eq!((front(&lost).screen(12), front(&lost).lost()), (0, 0));
    assert!(front(&held).line().all(|soldier| soldier.rifle.is_some_and(|gun| gun.faction == front(&held).ours)));
    for (level, region, count) in [(1, 4, 0), (2, 4, 1), (4, 1, 0)] {
        let run = play(false, level, region);
        assert_eq!(run.host.iter().filter(|soldier| soldier.kind == Kind::Bulwark).count(), count);
    }
}
#[test]
fn a_remote_attack_still_happens_while_the_landing_is_quiet() {
    let mut run = play(false, 1, 1);
    let hp = run.player.hp;
    ticks(&mut run, 1.);
    assert!(front(&run).quiet());
    assert_eq!(front(&run).patrol_scale(), 0.);
    assert!(run.host.iter().any(threat));
    assert!(run.host.iter().all(|foe| run.near(foe.x, foe.z) > 70.));
    ticks(&mut run, 9.);
    assert!(front(&run).line().any(|soldier| soldier.rifle.is_some_and(|rifle| rifle.fired.is_some())));
    assert_eq!(run.kills, 0);
    assert_eq!(run.player.hp, hp);
    run.front.as_mut().expect("deployed fixture").noise(95.);
    ticks(&mut run, 0.4);
    assert!(!front(&run).quiet());
    assert!(front(&run).patrol_scale() > 0.);
    ticks(&mut run, 78.);
    assert!(front(&run).quiet());
    assert!(run.vehicles.iter().filter(|car| car.fielded && car.running).count() <= 1);
}
#[test]
fn rescue_requires_a_second_press_and_a_living_escort() {
    let mut run = play(false, 1, 1);
    let survivor = front(&run).sites[1].at;
    stand(&mut run, survivor);
    assert!(run.work_front(true, 2.1));
    assert_eq!(front(&run).sites[1].task, Task::Escort);
    assert!(run.work_front(true, 2.1));
    assert_eq!(front(&run).sites[1].state, State::Open);
    run.work_front(false, DT);
    assert!(run.work_front(true, 1.3));
    assert_eq!(front(&run).sites[1].state, State::Moving);
    let exit = front(&run).exit;
    stand(&mut run, exit);
    ticks(&mut run, 3.);
    assert_eq!(front(&run).sites[1].state, State::Moving);
    let mut line = run.front.take().expect("deployed fixture");
    let id = line.sites[1].actor.expect("deployed fixture");
    line.strike_line(&mut run, id, 1000.);
    run.front = Some(line);
    ticks(&mut run, 0.5);
    assert_eq!(front(&run).sites[1].state, State::Lost);
    let intel = front(&run).sites.iter().find(|site| site.task == Task::Intel).expect("deployed fixture").at;
    stand(&mut run, intel);
    run.work_front(false, DT);
    assert!(run.work_front(true, 1.1));
    assert_eq!(front(&run).held(), 1);
    assert_eq!(run.operation.as_ref().expect("deployed fixture").exit().phase, Exit::Locked);
}
#[test]
fn defense_holds_its_guard_post_without_discounting_extraction() {
    let mut run = play(true, 2, 0);
    assert!(front(&run).quiet());
    assert!(run.host.is_empty());
    let post = front(&run).sites[0].at;
    stand(&mut run, post);
    ticks(&mut run, 9.);
    assert_eq!(front(&run).sites[0].state, State::Held);
    assert_eq!(front(&run).arrival_force(), 0);
    assert_eq!(run.operation.as_ref().expect("deployed fixture").exit().phase, Exit::Locked);
    run.operation.as_mut().expect("deployed fixture").exit_mut().call();
    ticks(&mut run, 0.5);
    let line = front(&run);
    assert_eq!(line.pulse.name(), "evac");
    assert!(line.details.iter().filter(|detail| detail.home == 0).all(|detail| detail.route == 0));
}

#[test]
fn distant_armour_does_not_spend_the_squads_respite() {
    let mut run = play(false, 2, 0);
    // Inject between the tick reset and the band update, when vehicles post their sounds.
    for _ in 0..3 {
        run.works.noises.push(([-96., 4., -30.], 95.));
        run.tick_operation(DT);
        ticks(&mut run, 0.5);
    }
    assert!(front(&run).quiet());
    run.works.noises.push(([run.player.x, 4., run.player.z], 95.));
    run.tick_operation(DT);
    ticks(&mut run, 0.4);
    assert!(!front(&run).quiet());
}

#[test]
fn the_stabilised_soldier_walks_the_route_and_holds_the_transmitter() {
    let mut run = play(false, 1, 0);
    let start = front(&run).sites[1].at;
    let exit = front(&run).exit;
    stand(&mut run, start);
    assert!(run.work_front(true, 2.1));
    run.work_front(false, DT);
    assert!(run.work_front(true, 1.3));
    let id = front(&run).sites[1].actor;
    let mut previous = start;
    for _ in 0..100 {
        let survivor = front(&run).line().find(|actor| Some(actor.id) == id).expect("escort alive");
        let at = here(survivor);
        assert!(gap(at, previous) < 3., "escort skipped a section of the road");
        previous = at;
        stand(&mut run, [at[0] + 1., at[1] + 1.]);
        ticks(&mut run, 0.5);
        if front(&run).sites[1].state == State::Held {
            break;
        }
    }
    assert!(gap(previous, exit) < 10.);
    assert_eq!(front(&run).sites[1].state, State::Held);
    let exit = run.operation.as_mut().expect("open mission").exit_mut();
    assert_eq!(exit.phase, Exit::Locked);
    exit.call();
    ticks(&mut run, 0.1);
    assert!(front(&run).covering(1));
}

#[test]
fn the_whole_patrol_goes_with_the_survivor_it_was_found_with() {
    let mut run = play(false, 1, 0);
    let (start, exit) = (front(&run).sites[1].at, front(&run).exit);
    let patrol = |run: &Run| -> Vec<Point> {
        let line = front(run);
        let of = line.details.iter().zip(&line.friends).filter(|(detail, _)| detail.home == 1);
        of.map(|(_, soldier)| here(soldier)).collect()
    };
    assert_eq!(patrol(&run).len(), 2);
    stand(&mut run, start);
    assert!(run.work_front(true, 2.1));
    // Nobody wanders off between the bandage and the order to move.
    ticks(&mut run, 40.);
    assert!(patrol(&run).iter().all(|&at| gap(at, start) < 12.), "{:?} left {start:?}", patrol(&run));
    run.work_front(false, DT);
    assert!(run.work_front(true, 1.3));
    for _ in 0..200 {
        let at = front(&run).sites[1].at;
        stand(&mut run, [at[0] + 1., at[1] + 1.]);
        ticks(&mut run, 0.5);
        run.host.retain(|foe| !threat(foe));
    }
    assert_eq!(front(&run).sites[1].state, State::Held);
    assert!(patrol(&run).iter().all(|&at| gap(at, exit) < 14.), "{:?} are not all at {exit:?}", patrol(&run));
}

#[test]
fn a_patrol_waits_with_its_survivor_for_a_squad_that_pulls_ahead() {
    let mut run = play(false, 1, 1);
    let start = front(&run).sites[1].at;
    stand(&mut run, start);
    assert!(run.work_front(true, 2.1));
    run.work_front(false, DT);
    assert!(run.work_front(true, 1.3));
    stand(&mut run, [start[0], start[1] + 60.]);
    for _ in 0..40 {
        run.host.retain(|foe| !threat(foe));
        ticks(&mut run, 0.5);
    }
    let line = front(&run);
    assert!(!line.sites[1].escorted);
    for (_, soldier) in line.details.iter().zip(&line.friends).filter(|(detail, _)| detail.home == 1) {
        assert!(gap(here(soldier), line.sites[1].at) < 12., "one walked on alone to {:?}", here(soldier));
    }
}

#[test]
fn cover_repairs_the_original_hull_and_keeps_the_primary_locked() {
    let mut run = play(false, 1, 2);
    let site = front(&run).sites.iter().find(|site| site.hull.is_some()).expect("stranded crew");
    let id = site.hull.expect("hull id");
    let car = *run.vehicle(id).expect("standing vehicle");
    assert!(!car.running);
    stand(&mut run, [car.x + 5.5, car.z]);
    ticks(&mut run, 4.);
    let progress = front(&run).sites.iter().find(|site| site.hull == Some(id)).expect("same crew").progress;
    assert!((0.4..0.65).contains(&progress), "repair progress {progress}");
    ticks(&mut run, 5.);
    assert!(run.vehicle(id).is_some_and(|hull| hull.running && hull.hp > car.hp));
    assert!(front(&run).sites.iter().any(|site| site.hull == Some(id) && site.state == State::Held));
    assert_eq!(run.operation.as_ref().expect("open mission").exit().phase, Exit::Locked);
}

#[test]
fn two_medics_must_release_before_guiding_the_survivor() {
    let mut run = play(false, 1, 1);
    let at = front(&run).sites[1].at;
    stand(&mut run, at);
    assert!(run.work_front(true, 1.9));
    run.seat = 1;
    assert!(run.work_front(true, 2.1));
    run.seat = 0;
    assert!(run.work_front(true, 1.5));
    assert_eq!(front(&run).sites[1].task, Task::Escort);
    assert_eq!(front(&run).sites[1].state, State::Open);
    run.work_front(false, DT);
    assert!(run.work_front(true, 1.3));
    assert_eq!(front(&run).sites[1].state, State::Moving);
    ticks(&mut run, 0.5);
    assert!(front(&run).sites[1].escorted);
    let exit = front(&run).exit;
    stand(&mut run, exit);
    ticks(&mut run, 0.5);
    assert!(!front(&run).sites[1].escorted);
    assert_eq!(front(&run).sites[1].state, State::Moving);
}

#[test]
fn a_replacement_commander_does_not_inherit_a_partial_hold() {
    let mut run = play(false, 1, 1);
    let at = front(&run).sites[1].at;
    stand(&mut run, at);
    assert!(run.work_front(true, 1.9));
    run.front.as_mut().expect("garrison").release_field(0);
    assert!(run.work_front(true, 0.2));
    assert_eq!(front(&run).sites[1].task, Task::Rescue);
    assert!(run.work_front(true, 1.9));
    assert_eq!(front(&run).sites[1].task, Task::Escort);
}

#[test]
fn recovery_calls_follow_real_hulls_and_never_replace_a_guard_post() {
    let run = play(false, 1, 1);
    let line = front(&run);
    assert_eq!(line.sites[0].task, Task::Post);
    let crew = line.sites.iter().find(|site| site.task == Task::Recover).expect("actual dispatch");
    let id = crew.hull.expect("request names a hull");
    assert_eq!(line.motors.pos(&run, id), Some(crew.at));
    assert!(!run.vehicle(id).expect("disabled vehicle").running);
}

#[test]
fn a_destroyed_repair_loses_its_escort_leg() {
    let mut run = play(false, 1, 2);
    let site = front(&run).sites.iter().find(|site| site.hull.is_some()).expect("stranded crew");
    let id = site.hull.expect("disabled vehicle");
    let [x, z] = site.at;
    stand(&mut run, [x + 5.5, z]);
    ticks(&mut run, 8.5);
    assert_eq!(front(&run).aid, Aid::Escort(id));
    run.car(id).expect("repaired hull").hp = 0.;
    ticks(&mut run, 0.5);
    assert!(front(&run).sites.iter().any(|site| site.hull == Some(id) && site.state == State::Lost));
    assert_eq!(front(&run).aid, Aid::Spent);
}

#[test]
fn intel_marks_one_real_approach_without_discounting_a_wave() {
    let mut run = play(false, 1, 1);
    let line = run.front.as_mut().expect("garrison");
    let mut report = Site::at(line.exit, Task::Intel);
    report.recorder = true;
    line.sites.push(report);
    line.act(line.sites.len() - 1);
    assert_eq!(line.arrival_force(), 0);
    assert!(line.intel);
    line.approach([12., 4.]);
    line.approach([30., 6.]);
    assert!(!line.intel);
    assert_eq!(line.approach.map(|(at, _)| at), Some([12., 4.]));
    line.sites.last_mut().expect("report").state = State::Lost;
    assert_eq!(line.arrival_force(), 0);
    assert_eq!(line.lost(), 0);
}

#[test]
fn strike_warning_reaches_only_the_exposed_commander_and_preempts_routine_calls() {
    let mut run = play(false, 1, 1);
    let mut line = run.front.take().expect("garrison");
    line.radio = None;
    line.report("Repair call", line.sites[0].at);
    assert_eq!(line.message(&run), None);
    let here = [run.player.x, run.player.z];
    line.announce("Report received");
    line.strike = Some(Strike { at: here, left: 2.5, caller: 9 });
    assert_eq!(line.message(&run), Some(("Observer firing. Clear the mark", 2.5)));
    stand(&mut run, line.sites[0].at);
    assert_eq!(line.message(&run), Some(("Report received", 4.5)));
}

#[test]
fn an_alarm_gets_one_pair_and_leaves_a_home_guard() {
    let mut run = play(false, 1, 0);
    let mut line = run.front.take().expect("garrison");
    for site in &mut line.sites {
        site.alarm = false;
    }
    line.sites[2].alarm = true;
    for _ in 0..2 {
        run.with_operation(|op, run| line.command(run, op));
        let mut incoming = line.details.iter().filter(|detail| detail.home != 2 && detail.route == 2);
        let home = incoming.next().expect("relief on the road").home;
        assert_eq!(incoming.next().map(|detail| detail.home), Some(home));
        assert!(incoming.next().is_none(), "other garrisons must not converge");
        assert!(line.details.iter().any(|detail| detail.home == home && detail.route == home));
    }
}

#[test]
fn rifle_fire_after_band_update_survives_the_tick_reset_and_is_consumed_once() {
    let mut run = play(false, 1, 1);
    let mut origin = None;
    for _ in 0..(12. / DT) as usize {
        ticks(&mut run, DT);
        if let Some(&(at, _)) = front(&run).pending.iter().find(|(_, reach)| *reach == crate::sortie::bands::SHOT) {
            origin = Some(at);
            break;
        }
    }
    let [x, _, z] = origin.expect("garrison fired");
    assert!(front(&run).quiet());
    stand(&mut run, [x + 34., z]);
    run.front.as_mut().expect("garrison").pending.push(([x, 4., z], 94.5));
    ticks(&mut run, 0.4);
    assert!(!front(&run).quiet());
    assert!(front(&run).pending.iter().all(|(_, reach)| *reach != 94.5));
}

#[test]
fn two_wings_inherit_the_watch_when_both_sentries_are_dead() {
    let mut run = play(false, 1, 0);
    let mut line = run.front.take().expect("garrison");
    for site in &mut line.sites {
        site.alarm = false;
    }
    for (detail, soldier) in line.details.iter_mut().zip(&mut line.friends) {
        if detail.home == 0 {
            if detail.wing {
                detail.route = 2;
            } else {
                soldier.hp = 0.;
            }
        } else if detail.wing {
            soldier.hp = 0.;
        }
    }
    line.sites[0].near = 2;
    line.sites[2].alarm = true;
    line.t = 30.;
    run.with_operation(|op, run| line.command(run, op));
    let wings = line.details.iter().filter(|detail| detail.home == 0 && detail.wing);
    assert_eq!(wings.clone().filter(|detail| detail.route == 0).count(), 1);
    assert_eq!(wings.filter(|detail| detail.route == 2).count(), 1);
    line.sites[2].alarm = false;
    line.t += 120.;
    run.with_operation(|op, run| line.command(run, op));
    assert!(line.details.iter().any(|detail| detail.wing && detail.home == 0 && detail.route == 0));
}

#[test]
fn a_vehicle_by_the_wounded_leaves_e_to_whoever_helps_them() {
    use crate::vehicle::arms::Arms;
    use crate::vehicle::roam::Roam;
    use crate::vehicle::{Frame, Vehicle};
    let mut run = play(false, 1, 1);
    let survivor = front(&run).sites[1].at;
    stand(&mut run, survivor);
    let me = run.player;
    let mut car = Vehicle::new(900, Frame::Panther, None, [me.x + 2.5, me.motion.height, me.z], 0.);
    (car.roam, car.running) = (Some(Roam::new(Arms::Roof, 0)), true);
    run.vehicles.push(car);
    let press = |run: &mut Run, seconds: f64| {
        run.work_operation(false, DT);
        for _ in 0..(seconds / DT) as usize {
            run.work_operation(true, DT);
        }
    };
    // Each press goes on for a while after it has done what it was for.
    press(&mut run, 2.6);
    assert_eq!((front(&run).sites[1].task, run.riding()), (Task::Escort, false));
    press(&mut run, 2.);
    assert_eq!((front(&run).sites[1].state, run.riding()), (State::Moving, false));
    press(&mut run, 0.6);
    assert!(run.riding());
}

#[test]
fn the_distress_bonus_uses_real_actors_and_a_stabilized_engineer_is_not_yet_home() {
    for defense in [false, true] {
        let mut packet = orders(defense, 1, Some(1));
        packet.extend(words(&[0x4146_5452, 0]));
        let mut run = deployed(&mut map(), &packet);
        ticks(&mut run, 1.);
        let survivor = front(&run).refugee().expect("engineer").0;
        stand(&mut run, survivor);
        let issue = |run: &mut Run| {
            let mut line = run.front.take().expect("garrison");
            line.t = 10.;
            line.radio = None;
            run.with_operation(|operation, run| {
                line.update_sites(run, operation);
                line.radio = None;
                line.distress(run, operation);
            });
            run.front = Some(line);
        };
        issue(&mut run);
        assert_eq!(front(&run).radio.expect("radio").0, "Engineer down. Stabilize for relief");
        assert!(!front(&run).engineers_rescued());
        assert!(run.work_front(true, 2.1));
        issue(&mut run);
        assert!(!front(&run).next_strike.is_finite());
        assert_eq!(front(&run).sites[1].task, Task::Escort);
        assert!(!front(&run).engineers_rescued());
        run.work_front(false, DT);
        assert!(run.work_front(true, 1.3));
        let mut line = run.front.take().expect("garrison");
        let id = line.sites[1].actor.expect("engineer");
        let exit = line.exit;
        let soldier = line.friends.iter_mut().find(|soldier| soldier.id == id).expect("alive");
        [soldier.x, soldier.z] = exit;
        stand(&mut run, exit);
        run.with_operation(|operation, run| line.update_sites(run, operation));
        assert!(line.engineers_rescued());
        line.strike_line(&mut run, id, 1000.);
        assert!(!line.engineers_rescued());
    }
}

#[test]
fn field_effects_are_verified_and_apply_to_both_missions() {
    for tail in [&[0x4146_5452][..], &[0x4146_5452, 32], &[0x4146_5452, 0, 0], &[0x4146_5453, 1]] {
        let mut packet = words(&[0x4652_4e54, 1, 1, 0]);
        packet.extend(words(tail));
        assert!(Survey::read(&mut Reader(&packet), 17).is_none());
    }
    for defense in [false, true] {
        let mut packet = orders(defense, 1, Some(1));
        packet.extend(words(&[0x4146_5452, i32::from(INTEL | ENGINEERS)]));
        let mut run = deployed(&mut map(), &packet);
        ticks(&mut run, 1.);
        assert_eq!(front(&run).arrival_force(), 0);
        assert!(front(&run).intel && front(&run).has(ENGINEERS));
        assert!(!front(&run).next_strike.is_finite());
    }
}

#[test]
fn the_fletcher_falls_once_and_only_the_recorder_can_pay_for_the_recovery() {
    for defense in [false, true] {
        let mut packet = orders(defense, 1, Some(1));
        packet.extend(words(&[0x4146_5452, 0]));
        let mut run = deployed(&mut map(), &packet);
        ticks(&mut run, 1.);
        let mut line = run.front.take().expect("garrison");
        let [x, z] = line.sites[0].at;
        stand(&mut run, [x - 24., z]);
        line.t = 80.;
        line.sites[0].alarm = true;
        line.radio = None;
        line.recon(&mut run);
        assert!(line.wreck.is_some());
        line.t += 4.1;
        line.falling(&mut run);
        assert!(!line.sites.iter().any(|site| site.recorder));
        line.t += 6.;
        line.falling(&mut run);
        line.recon(&mut run);
        line.falling(&mut run);
        assert_eq!(line.sites.iter().filter(|site| site.recorder).count(), 1);
        stand(&mut run, [x, z]);
        let id = line.offered(&run).expect("flight recorder");
        assert!(line.sites[id].recorder);
        run.front = Some(line);
        assert!(run.work_front(true, 1.1));
        assert_eq!(front(&run).sites[id].state, State::Held);
        assert!(!front(&run).engineers_rescued());
        assert_eq!(front(&run).offered(&run), None);
    }
}

#[test]
fn a_late_appeal_never_promises_more_time_than_the_casualty_has() {
    let mut packet = orders(false, 1, Some(1));
    packet.extend(words(&[0x4146_5452, 0]));
    let mut run = deployed(&mut map(), &packet);
    ticks(&mut run, 1.);
    let mut line = run.front.take().expect("garrison");
    stand(&mut run, line.refugee().expect("engineer").0);
    line.t = 100.;
    line.radio = None;
    run.with_operation(|operation, run| {
        line.sites[1].left = 1.;
        line.distress(run, operation);
        assert!(!line.calling(), "no time to stabilize");
        line.sites[1].left = 7.;
        line.distress(run, operation);
    });
    run.front = Some(line);
    assert!(run.state_json().contains(r#""distress":{"site":1,"left":7}"#));
}

#[test]
fn a_medic_can_answer_on_the_final_frame_between_garrison_updates() {
    for (late, rewarded) in [(0., true), (DT, false)] {
        let mut packet = orders(false, 1, Some(1));
        packet.extend(words(&[0x4146_5452, 0]));
        let mut run = deployed(&mut map(), &packet);
        ticks(&mut run, 1.);
        let survivor = front(&run).refugee().expect("engineer").0;
        stand(&mut run, survivor);
        let mut line = run.front.take().expect("garrison");
        line.t = 10.;
        run.with_operation(|operation, run| {
            line.update_sites(run, operation);
            line.radio = None;
            line.distress(run, operation);
        });
        assert!(line.calling());
        line.t = 55. - DT + late;
        line.next_update = 55.15;
        line.next_strike = 100.;
        run.front = Some(line);
        assert!(run.work_front(true, 2.1));
        run.with_operation(|op, run| run.front_tick(op, DT));
        assert!(!front(&run).calling());
        assert_eq!(front(&run).next_strike, 100.);
        assert_eq!(front(&run).intel, rewarded);
    }
}
