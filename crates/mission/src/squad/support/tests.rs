//! These go through the same commands, launch, damage, supply and Company turns as a mission.

use super::*;
use crate::land::field;
use crate::operation::Operation;
use crate::squad::{Commander, Kits, Manifest};
use crate::tables::{Gun, Kind};
use crate::tick::DT;
use crate::{Act, Command, Input, Options, Profile};
use alloc::vec::Vec;

fn deployed() -> Run {
    let mut land = field::land(&[]);
    let operation = Operation::read(&field::orders(0), &mut land).expect("a sortie");
    let mut run = Run::at_title(None, Options::default(), 7);
    run.deploy(land, operation);
    run.muster(&Kits { me: Some(field::kits(1)[0]), mates: field::kits(2), ..Kits::default() });
    run.player.pitch = 0.;
    run.t = 10.;
    run
}

fn group(run: &mut Run) {
    for x in [-2., -1., 0., 1., 2.] {
        run.spawn(Kind::Husk, x, 127., 0.);
    }
}

fn pending(run: &Run) -> Option<Call> {
    run.squad.as_ref().unwrap().radio.pending
}

fn confirm(run: &mut Run) {
    run.t = pending(run).expect("a radio request").due;
    run.squad_support(None);
    assert!(pending(run).is_none());
}

#[test]
fn an_engaged_group_calls_a_real_strike_and_credits_the_spotter() {
    let mut run = deployed();
    group(&mut run);
    let personal = run.support.calls;
    run.squad_support(None);
    assert!(pending(&run).is_none(), "still quiet");
    run.t += 1.;
    run.squad.as_mut().unwrap().hot = run.t + 1.;
    run.squad_support(None);
    let call = pending(&run).unwrap();
    assert_eq!(call.piece, ARTILLERY);
    run.command(Command::RequestSupport);
    assert_eq!(pending(&run), Some(call), "never double up");
    confirm(&mut run);
    assert_eq!(run.works.strikes.len(), 1);
    assert_eq!(run.support.calls, personal);
    let radio = &run.squad.as_ref().unwrap().radio;
    let reserve = radio.reserve[0].as_ref().unwrap();
    assert_eq!(reserve.wait(ARTILLERY, run.t), 150.);
    let mut copy = run.clone();
    copy.squad.as_mut().unwrap().radio.reserve[0] = None;
    assert_ne!(run.fingerprint(), copy.fingerprint(), "future readiness is part of agreement");
    for _ in 0..135 {
        run.t += DT;
        run.advance_works(DT);
    }
    assert_eq!(run.host.iter().filter(|foe| foe.hp <= 0.).count(), 5);
    assert_eq!(run.squad.as_ref().unwrap().mate(call.slot).unwrap().kills, 5);
    assert_eq!(run.kills, 0);
    assert!(!run.mates_doing());
}

#[test]
fn a_single_rifle_target_needs_an_order_and_a_clear_mark() {
    let mut run = deployed();
    run.spawn(Kind::Husk, 0., 126., 0.);
    run.squad.as_mut().unwrap().hot = 100.;
    run.squad_support(None);
    assert!(pending(&run).is_none());
    run.player.pitch = 0.65;
    run.command(Command::RequestSupport);
    assert!(pending(&run).is_none());
    run.player.pitch = 0.;
    run.command(Command::RequestSupport);
    let call = pending(&run).expect("the target under the crosshair");
    assert_eq!(call.at, [0., 126.]);
    let mut after = run.clone();
    after.host[0].hp = 0.;
    confirm(&mut after);
    assert!(after.works.strikes.is_empty());
    let mut unsafe_mark = run.clone();
    unsafe_mark.player.z = 138.;
    confirm(&mut unsafe_mark);
    assert!(unsafe_mark.works.strikes.is_empty());
    let mut interrupted = run.clone();
    let mate = interrupted.squad.as_mut().unwrap().mates.iter_mut().find(|mate| mate.slot == call.slot).unwrap();
    mate.errand = Some(0);
    confirm(&mut interrupted);
    assert!(interrupted.works.strikes.is_empty());
    for copy in [after, unsafe_mark, interrupted] {
        assert!(copy.squad.as_ref().unwrap().radio.reserve[0].is_none());
    }
    confirm(&mut run);
    assert_eq!(run.works.strikes.len(), 1);
}

#[test]
fn locked_offline_crowded_and_unavailable_support_is_never_spent() {
    let mut run = deployed();
    group(&mut run);
    run.stage.field_support = false;
    run.command(Command::RequestSupport);
    assert!(pending(&run).is_none());
    run.stage.field_support = true;
    run.support.calls.ranks[ARTILLERY as usize - 1] = 0;
    run.command(Command::RequestSupport);
    assert!(pending(&run).is_none());
    run.support.calls.ranks[ARTILLERY as usize - 1] = 1;
    run.player.vz = -6.;
    run.command(Command::RequestSupport);
    assert!(pending(&run).is_none(), "a friendly is running into the footprint");
    run.player.vz = 0.;
    run.squad.as_mut().unwrap().mates[0].body.z = 130.;
    run.drop_mate(0);
    run.command(Command::RequestSupport);
    assert!(pending(&run).is_none(), "a casualty lies too close");
    assert!(run.squad.as_ref().unwrap().radio.reserve[0].is_none());
}

#[test]
fn field_supplies_arrive_for_the_wounded_without_overwriting_a_crate_or_wrist_timer() {
    let mut run = deployed();
    run.player.hp = 25.;
    let before = run.cooldowns();
    run.squad_support(None);
    assert_eq!(pending(&run).unwrap().piece, SUPPLY);
    let mut interrupted = run.clone();
    let existing = [run.player.x + 5., run.player.z];
    assert!(interrupted.leave_crate(existing));
    confirm(&mut interrupted);
    assert_eq!(interrupted.support.supplies, Some(existing));
    assert!(interrupted.squad.as_ref().unwrap().radio.reserve[0].is_none());
    confirm(&mut run);
    assert_eq!(run.cooldowns(), before);
    assert!(run.collect_supplies());
    assert!(run.player.hp > 25.);
    assert!(!run.collect_supplies());
    run.t += QUIET + 1.;
    run.player.hp = 25.;
    run.command(Command::RequestSupport);
    assert!(pending(&run).is_none(), "the reserve is rearming");
}

#[test]
fn a_crate_left_behind_or_already_shared_does_not_end_the_squads_supplies() {
    for (far, shared, calls) in [(40., 0, true), (3., 1, true), (3., 0, false)] {
        let mut run = deployed();
        run.player.hp = 25.;
        let old = [run.player.x + far, run.player.z];
        (run.support.supplies, run.support.shared) = (Some(old), shared);
        run.squad_support(None);
        assert_eq!(pending(&run).is_some(), calls, "a crate {far} m off, shared {shared}");
        if calls {
            confirm(&mut run);
            assert_ne!(run.support.supplies, Some(old));
            assert!(run.collect_supplies() && run.player.hp > 25.);
        }
    }
}

#[test]
fn each_fitted_strike_uses_its_live_pattern_and_rank() {
    for piece in [ARTILLERY, STRAFE, BEAM, BARRAGE, WALKING, RAILCANNON] {
        let mut run = deployed();
        run.support.calls.brought[2] = piece;
        run.support.calls.ranks[piece as usize - 1] = 4;
        run.spawn(Kind::Husk, 0., if matches!(piece, WALKING | BARRAGE) { 110. } else { 126. }, 0.);
        // Some barrage seeds place a shell too near the caller, including at maximum reach.
        for _ in 0..32 {
            run.command(Command::RequestSupport);
            if pending(&run).is_some() {
                break;
            }
            run.t += 1.;
        }
        assert_eq!(pending(&run).map(|call| call.piece), Some(piece));
        confirm(&mut run);
        let strike = &run.works.strikes[0];
        assert_eq!(strike.piece, piece);
        assert!(matches!(strike.by, Caller::Squadmate { seat: 0, .. }));
        let calls = run.squad.as_ref().unwrap().radio.reserve[0].as_ref().unwrap();
        assert_eq!(calls.rank(piece), 4);
        assert!(calls.wait(piece, run.t) > 0.);
    }
}

fn guest_strike(nest_z: f64) -> (Run, Input) {
    let mut land = field::land(&[]);
    let operation = Operation::read(&field::orders(0), &mut land).unwrap();
    assert!(land.field.register([0., 12.75, nest_z], [1.9, 1.5, 1.9], 0., crate::destruction::field::Kind::Nest));
    let mut profile = Profile::new_file();
    profile.starter = Some(Gun::Dorset);
    let leader = Commander { profile, kit: Some(field::kits(1)[0]), options: Options::default() };
    let manifest = Manifest {
        commanders: vec![leader.clone(), leader],
        mates: vec![(1, field::kits(1)[0])],
        soldiers: Vec::new(),
        worlds: Default::default(),
        cargo: None,
        minds: Default::default(),
    };
    let mut run = Run::company(land, operation, &manifest, 7).unwrap();
    run.host.clear();
    run.spawn(Kind::Nest, 0., nest_z, 0.);
    run.command(Command::RequestSupport);
    assert!(pending(&run).is_none(), "the host cannot borrow a guest's recruit");
    let order = Input { held: Default::default(), look: None, acts: vec![Act::Command(Command::RequestSupport)] };
    let idle = Input { held: Default::default(), look: None, acts: Vec::new() };
    run.seen_by(1, |view| {
        view.player.pitch = 0.;
        view.player.yaw = libm::atan2(-view.player.x, view.player.z - nest_z);
    });
    run.tick_company([Some(&idle), Some(&order), None, None]);
    assert_eq!(pending(&run).map(|call| (call.seat, call.slot)), Some((1, 2)));
    (run, idle)
}

#[test]
fn an_ai_commander_calls_their_own_strike_and_nobody_elses() {
    let company = |role| {
        let mut land = field::land(&[]);
        let operation = Operation::read(&field::orders(0), &mut land).unwrap();
        let mut profile = Profile::new_file();
        profile.starter = Some(Gun::Dorset);
        let leader = Commander { profile, kit: Some(field::kits(1)[0]), options: Options::default() };
        let mut soldier = crate::soldier::Soldier::default();
        soldier.role = role;
        let manifest = Manifest {
            commanders: vec![leader.clone(), leader],
            mates: Vec::new(),
            soldiers: vec![Default::default(), soldier],
            worlds: Default::default(),
            cargo: None,
            minds: Default::default(),
        };
        let mut run = Run::company(land, operation, &manifest, 7).unwrap();
        run.host.clear();
        run.t = 10.;
        for x in [-2., -1., 0., 1., 2.] {
            run.spawn(Kind::Husk, x, 122., 0.);
        }
        let idle = Input::default();
        let mut heard = Vec::new();
        for _ in 0..120 {
            run.tick_company([Some(&idle), None, None, None]);
            let said = run.said();
            heard.extend(run.heard_by(0, &said));
            if !run.works.strikes.is_empty() {
                break;
            }
        }
        (run, heard)
    };
    let (mut run, heard) = company(Some(crate::soldier::Role::Scout));
    assert_eq!(run.works.strikes.first().map(|strike| strike.by), Some(Caller::Squadmate { seat: 1, slot: 1 }));
    assert!(!heard.iter().any(|event| matches!(event, crate::events::Event::Announce { .. })), "{heard:?}");
    let squad = run.squad.as_ref().unwrap();
    assert!(squad.said.is_none() && squad.radio.reserve[0].is_none());
    assert!(squad.radio.reserve[1].as_ref().unwrap().wait(ARTILLERY, run.t) > 140.);
    run.squad.as_mut().unwrap().radio.pending = squad_call(&run);
    run.tick_company([None, None, None, None]);
    assert!(pending(&run).is_none(), "nobody is there to lead them");
    assert!(company(None).0.works.strikes.is_empty(), "a commander who lost their link calls nothing");
}

/// The last strike called, as its request was.
fn squad_call(run: &Run) -> Option<Call> {
    let strike = run.works.strikes.first()?;
    let Caller::Squadmate { seat, slot } = strike.by else { return None };
    let at = [strike.at[0], strike.at[2]];
    let (piece, seed, yaw) = (strike.piece, strike.seed, strike.yaw);
    Some(Call { seat, slot, piece, at, target: None, seed, yaw, due: run.t + 1., ordered: false })
}

#[test]
fn a_moving_spotter_cancels_before_stepping_into_the_artillery_margin() {
    let (mut run, idle) = guest_strike(127.);
    let call = pending(&run).expect("a clear mark at first");
    for _ in 0..45 {
        run.tick_company([Some(&idle), Some(&idle), None, None]);
        if pending(&run).is_none() {
            break;
        }
    }
    let team = run.squad.as_ref().unwrap();
    let spotter = team.mate(call.slot).unwrap();
    let body = &spotter.body;
    let ahead = [body.x + 2. * body.vx, body.z + 2. * body.vz];
    let margin = ordnance::blast::ARTILLERY.push + 3.;
    assert!(apart(call.at, spotter.at()) > margin);
    assert!(apart(call.at, ahead) < margin);
    assert!(pending(&run).is_none());
    assert!(run.works.strikes.is_empty());
    assert!(team.radio.reserve[1].is_none());
}

#[test]
fn a_guest_keeps_ownership_and_the_radio_wait_survives_rejoin() {
    let (mut run, idle) = guest_strike(118.);
    let mut abandoned = run.clone();
    abandoned.tick_company([Some(&idle), None, None, None]);
    assert!(pending(&abandoned).is_none());
    assert!(abandoned.works.strikes.is_empty());
    let mut replay = run.clone();
    for world in [&mut run, &mut replay] {
        for _ in 0..45 {
            world.tick_company([Some(&idle), Some(&idle), None, None]);
        }
        assert!(matches!(
            world.works.strikes.first().map(|strike| strike.by),
            Some(Caller::Squadmate { seat: 1, slot: 2 })
        ));
        world.tick_company([Some(&idle), None, None, None]);
        world.tick_company([Some(&idle), Some(&idle), None, None]);
        let radio = &world.squad.as_ref().unwrap().radio;
        assert!(radio.reserve[0].is_none());
        assert!(radio.reserve[1].as_ref().unwrap().wait(ARTILLERY, world.t) > 140.);
        assert!(world.seen_by(1, |view| view.offers_piece(ARTILLERY)));
        assert!(world.state_json().contains("\"squadmate\":2"));
    }
    assert_eq!(run.fingerprint(), replay.fingerprint());
}

#[test]
fn check_the_whole_strafing_lane_and_cancel_if_a_friendly_enters_it() {
    let mut run = deployed();
    run.support.calls.brought[2] = STRAFE;
    run.support.calls.ranks[STRAFE as usize - 1] = 1;
    run.spawn(Kind::Husk, 0., 126., 0.);
    run.request_support(Some(1));
    let call = pending(&run).unwrap();
    assert_eq!(call.piece, STRAFE);
    let ahead = 29.;
    let other = &mut run.squad.as_mut().unwrap().mates[1];
    other.body.x = call.at[0] + libm::sin(call.yaw) * ahead;
    other.body.z = call.at[1] - libm::cos(call.yaw) * ahead;
    confirm(&mut run);
    assert!(run.works.strikes.is_empty());
    assert!(run.squad.as_ref().unwrap().radio.reserve[0].is_none());
}

#[test]
fn a_strafing_run_that_spares_a_friend_at_first_still_opens_with_its_report() {
    let mut run = deployed();
    let by = Caller::Squadmate { seat: 0, slot: 1 };
    run.launch(STRAFE, [0., 12., 126.], 0., 7, ordnance::LOCK, by);
    let friend = &mut run.squad.as_mut().unwrap().mates[1].body;
    (friend.x, friend.z) = (0., 128.);
    let heard = |run: &Run| {
        run.events.iter().filter(|event| matches!(event, crate::events::Event::Ordnance { what: "guns", .. })).count()
    };
    for _ in 0..74 {
        run.advance_works(DT);
    }
    assert_eq!(heard(&run), 0, "the first rounds would pass the friend too near");
    for _ in 0..60 {
        run.advance_works(DT);
    }
    assert_eq!(heard(&run), 1);
}

#[test]
fn a_covered_target_cannot_spend_the_call_or_turn_it_into_a_drop() {
    let mut run = deployed();
    run.player.hp = 30.;
    run.spawn(Kind::Husk, 0., 126., 0.);
    let land = run.land.as_deref_mut().unwrap();
    assert!(land.field.register([0., 17., 126.], [8., 0.5, 8.], 0., crate::destruction::field::Kind::Bay));
    run.command(Command::RequestSupport);
    assert!(pending(&run).is_none());
    assert!(run.squad.as_ref().unwrap().radio.reserve[0].is_none());
}

#[test]
fn a_downed_caller_immediately_releases_the_channel_without_spending_anything() {
    let mut run = deployed();
    group(&mut run);
    run.request_support(Some(1));
    assert_eq!(pending(&run).unwrap().slot, 1);
    run.drop_mate(0);
    run.squad_support(None);
    assert!(pending(&run).is_none());
    assert!(run.squad.as_ref().unwrap().radio.reserve[0].is_none());
    assert!(run.works.strikes.is_empty());
}

#[test]
fn supplies_are_cancelled_if_the_spotter_loses_range_before_delivery() {
    let mut run = deployed();
    run.player.hp = 25.;
    run.request_support(Some(1));
    assert_eq!(pending(&run).unwrap().piece, SUPPLY);
    run.squad.as_mut().unwrap().mates[0].body.x = 80.;
    confirm(&mut run);
    assert!(run.support.supplies.is_none());
    assert!(run.squad.as_ref().unwrap().radio.reserve[0].is_none());
}

#[test]
fn rail_cannot_retarget_onto_a_friendly_after_lock_or_refund_a_confirmed_shot() {
    let mut run = deployed();
    run.support.calls.brought[2] = RAILCANNON;
    run.support.calls.ranks[RAILCANNON as usize - 1] = 1;
    let marked = run.spawn(Kind::Husk, 0., 126., 0.);
    run.request_support(Some(1));
    confirm(&mut run);
    run.advance_works(DT);
    assert_eq!(run.works.strikes.len(), 1);
    run.host[marked].hp = 0.;
    let replacement = run.spawn(Kind::Husk, 0., 149., 0.);
    run.advance_works(DT);
    assert!(run.works.strikes.is_empty());
    assert_eq!(run.host[replacement].hp, run.host[replacement].full);
    let reserve = run.squad.as_ref().unwrap().radio.reserve[0].as_ref().unwrap();
    assert!(reserve.wait(RAILCANNON, run.t) > 0.);
    assert!(run.offers_piece(RAILCANNON));
}

#[test]
fn after_the_rail_fires_a_late_arrival_does_not_erase_its_slug() {
    let mut run = deployed();
    let target = run.spawn(Kind::Husk, 0., 126., 0.);
    let by = Caller::Squadmate { seat: 0, slot: 1 };
    run.launch(RAILCANNON, [0., 12., 126.], 0., 7, ordnance::LOCK, by);
    // The rail fires 50 ms before its 1.25 s impact.
    for _ in 0..73 {
        run.advance_works(DT);
    }
    assert!(run.host[target].hp > 0.);
    run.squad.as_mut().unwrap().mates[1].body.z = 126.;
    for _ in 0..4 {
        run.advance_works(DT);
    }
    assert_eq!(run.host[target].hp, 0.);
}

#[test]
fn delayed_beam_burns_keep_the_downed_spotters_credit_and_restore_nested_sources() {
    let mut run = deployed();
    let victim = run.spawn(Kind::Husk, 0., 126., 0.);
    run.as_spotter(Some(1), |run| {
        run.scorch(victim, 50., 2., run.fire_source());
    });
    run.drop_mate(0);
    run.as_spotter(Some(2), |run| {
        run.settle_harm(victim);
        assert_eq!(run.firing_spotter(), Some(2));
        assert_eq!(run.doer(), 2);
    });
    assert_eq!(run.kills, 0);
    assert_eq!(run.squad.as_ref().unwrap().mate(1).unwrap().kills, 1);
    assert_eq!(run.squad.as_ref().unwrap().mate(2).unwrap().kills, 0);
    assert!(!run.mates_doing());
    assert_eq!(run.firing_spotter(), None);
}

#[test]
fn a_vacated_company_cannot_resume_a_pending_call_on_reconnect() {
    let (mut run, idle) = guest_strike(118.);
    run.tick_company([None, None, None, None]);
    assert!(pending(&run).is_none());
    run.tick_company([Some(&idle), Some(&idle), None, None]);
    assert!(pending(&run).is_none());
    assert!(run.squad.as_ref().unwrap().radio.reserve[1].is_none());
}

#[test]
fn a_moving_friendly_panther_stops_the_launch_before_entering_the_blast() {
    use crate::vehicle::{Frame, Vehicle};
    let mut run = deployed();
    run.spawn(Kind::Husk, 0., 126., 0.);
    let mut car = Vehicle::new(77, Frame::Panther, None, [8., 12., 147.], 0.);
    car.motion.speed = 9.;
    run.vehicles.push(car);
    run.request_support(Some(1));
    assert!(pending(&run).is_none());
    run.vehicles[0].motion.speed = 0.;
    run.request_support(Some(1));
    assert!(pending(&run).is_some());
}

#[test]
fn the_fletcher_holds_its_bomb_if_a_friendly_enters_before_release() {
    let mut run = deployed();
    group(&mut run);
    run.request_support(Some(1));
    confirm(&mut run);
    assert_eq!(run.works.strikes.len(), 1);
    run.player.z = 127.;
    for _ in 0..70 {
        run.advance_works(DT);
    }
    let shown = run.state_json();
    assert!(shown.contains("\"bomber\""), "the jet flies on over the friend it spared");
    assert!(!shown.contains("\"release\""), "with its bomb still under it");
    for _ in 0..350 {
        run.advance_works(DT);
    }
    assert!(run.works.strikes.is_empty());
    assert!(run.host.iter().all(|foe| foe.hp == foe.full));
    assert!(run.squad.as_ref().unwrap().radio.reserve[0].is_some());
}

#[test]
fn a_commanders_spotter_reserve_is_only_for_their_recruits() {
    let mut run = deployed();
    group(&mut run);
    let squad = run.squad.as_mut().expect("squad");
    squad.hot = run.t + 1.;
    for mate in &mut squad.mates {
        mate.soldier.role = Some(crate::soldier::Role::Scout);
    }
    run.squad_support(None);
    run.command(Command::RequestSupport);
    assert!(pending(&run).is_none());
    run.squad.as_mut().expect("squad").mates[1].soldier.role = None;
    run.command(Command::RequestSupport);
    assert_eq!(pending(&run).expect("own spotter").slot, 2);
}
