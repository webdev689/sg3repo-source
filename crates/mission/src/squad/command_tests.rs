//! Exercise the same input, recovery clock and Company turns that run in a room.
use super::*;
use crate::tables::Kind;
use crate::tick::DT;
use crate::{Act, Input};
use rules::recovery::{LIFT_TICKS, LOWER_TICKS, REVIVE_TICKS, State};

fn step(run: &mut Run, held: bool, ticks: u32) {
    for _ in 0..ticks {
        run.t += DT;
        run.tick_squad(held, DT);
    }
}

fn party(run: &Run) -> &Squad {
    run.squad.as_deref().expect("squad")
}

fn casualty(run: &Run) -> State {
    party(run).mates[0].fall.expect("patient").state()
}

fn patient() -> Run {
    let mut run = two(&[], &[], [0., 150.], [1., 150.]);
    run.player.yaw = 0.;
    run.host.clear();
    run.drop_mate(0);
    run
}

#[test]
fn carry_and_set_down_spend_nothing_then_a_revive_spends_one() {
    let mut run = patient();
    let charges = party(&run).left();
    assert!(charges > 0);
    run.command(Command::Carry);
    assert_eq!(casualty(&run), State::Lift);
    step(&mut run, false, LIFT_TICKS);
    assert!(run.hauls());
    run.player.x += 5.;
    step(&mut run, false, 1);
    assert_eq!(party(&run).mates[0].body.x, run.player.x);
    step(&mut run, true, LOWER_TICKS + REVIVE_TICKS);
    assert_eq!(casualty(&run), State::Down, "a held set-down cannot start treatment");
    assert_eq!(party(&run).left(), charges);
    step(&mut run, false, 1);
    step(&mut run, true, REVIVE_TICKS);
    assert!(party(&run).mates[0].up());
    assert_eq!(party(&run).left(), charges - 1);
}

#[test]
fn no_remote_lift_or_stealing_an_active_revive() {
    let mut run = patient();
    run.player.x = 8.;
    run.command(Command::Carry);
    assert_eq!(casualty(&run), State::Down);
    run.player.x = 0.;
    step(&mut run, true, 12);
    run.command(Command::Carry);
    assert_eq!(casualty(&run), State::Revive);
    step(&mut run, false, 1);
    run.command(Command::Carry);
    assert_eq!(casualty(&run), State::Lift);
}

#[test]
fn carry_order_reserves_one_helper_and_focus_does_not_pull_them_off() {
    let mut run = patient();
    let mut mate = Mate::new(2, field::kits(1)[0], run.soldier, run.player, 1);
    mate.body.x = 1.5;
    run.squad.as_mut().expect("team").mates.push(mate);
    let charges = party(&run).left();
    run.command(Command::Evacuate);
    let responder = |run: &Run| party(run).mates[1].errand;
    assert_eq!(responder(&run), Some(1));
    run.command(Command::Revive);
    let foe = run.spawn(Kind::Husk, 0., 136., 0.);
    run.host[foe].t = 2.;
    run.command(Command::FocusFire);
    assert_eq!(responder(&run), Some(1));
    run.host.clear();
    step(&mut run, false, LIFT_TICKS + 10);
    assert_eq!(casualty(&run), State::Carry);
    assert!(party(&run).carries(2));
    run.command(Command::Follow);
    step(&mut run, false, LOWER_TICKS + 1);
    assert_eq!(casualty(&run), State::Down);
    assert_eq!(party(&run).left(), charges);
}

#[test]
fn a_company_guest_can_carry_the_host_and_replay_the_same_recovery() {
    let mut run = two_commanders();
    let idle = Input::default();
    run.tick_company([Some(&idle), Some(&idle), None, None]);
    let mate = &mut run.squad.as_mut().expect("squad").mates[0];
    mate.body.x = run.player.x + 1.;
    mate.body.z = run.player.z;
    run.drop_player();
    let start = party(&run).left();
    assert!(start > 0);
    let mut replay = run.clone();
    let lift = Input { acts: vec![Act::Command(Command::Carry)], ..Input::default() };
    for frame in 0..LIFT_TICKS + 3 {
        for game in [&mut run, &mut replay] {
            game.host.clear();
            game.tick_company([Some(&idle), Some(if frame == 0 { &lift } else { &idle }), None, None]);
        }
    }
    assert_eq!(run.fingerprint(), replay.fingerprint());
    assert_eq!(party(&run).left(), start);
    assert!(run.seen_by(1, |guest| guest.hauls()));
    assert_eq!(party(&run).down.expect("commander").state(), State::Carry);
}

#[test]
fn the_crosshair_gives_separate_posts_and_a_focus_without_changing_them() {
    let mut run = two(&[], &[], [0., 150.], [-2., 149.]);
    run.muster(&Kits { mates: field::kits(3), ..Kits::default() });
    run.host.clear();
    run.player.yaw = 0.;
    run.player.pitch = -0.16;
    run.command(Command::MoveHold);
    let posts = |run: &Run| party(run).mates.iter().map(|mate| mate.order).collect::<Vec<_>>();
    let assigned = posts(&run);
    assert_eq!(assigned.len(), 3);
    assert!(assigned.iter().all(|order| matches!(order, Order::Hold([_,_,z]) if *z < 145.)));
    assert_ne!(assigned[1], assigned[2]);
    run.player.pitch = 0.5;
    run.command(Command::MoveHold);
    assert_eq!(posts(&run), assigned, "an invalid mark preserves orders");
    let index = run.spawn(Kind::Husk, 0., 134., 0.);
    run.host[index].t = 1.;
    let id = run.host[index].id;
    run.player.pitch = -0.05;
    run.command(Command::FocusFire);
    assert!(party(&run).mates.iter().all(|mate| mate.focus.is_some_and(|(who, _)| who == id)));
    assert_eq!(posts(&run), assigned);
    run.host.clear();
    step(&mut run, false, 300);
    for mate in &party(&run).mates {
        let Order::Hold([x, _, z]) = mate.order else { panic!("forgot the order") };
        assert!(apart(mate.at(), [x, z]) < 2.);
        assert!(mate.focus.is_none());
    }
}

#[test]
fn a_kicked_sight_marks_the_same_enemy_and_ground_as_a_steady_sight_and_preserves_input() {
    let mut run = two(&[], &[], [0., 150.], [-2., 149.]);
    run.outfit(Loadout::new(crate::tables::Gun::Dorset, 6, 0).unwrap());
    run.host.clear();
    run.pose(Action::Idle);
    run.t = 1.;
    run.shoot();
    let (drift, climb) = run.kick_offset();
    assert!(climb > 0.05);
    let mut steady = run.clone();
    steady.firearm.kick = None;
    for game in [&mut steady, &mut run] {
        let (yaw, pitch) = game.kick_offset();
        (game.player.yaw, game.player.pitch) = (-yaw, -0.16 - pitch);
        game.command(Command::MoveHold);
        assert_eq!((game.player.yaw, game.player.pitch), (-yaw, -0.16 - pitch));
    }
    let post = |game: &Run| {
        let Order::Hold(position) = party(game).mates[0].order else { panic!("missing post") };
        position
    };
    for (a, b) in post(&steady).into_iter().zip(post(&run)) {
        assert!((a - b).abs() < 1e-5);
    }
    let index = run.spawn(Kind::Husk, 0., 134., 0.);
    run.host[index].t = 1.;
    let id = run.host[index].id;
    let raw = (-drift, -0.05 - climb);
    (run.player.yaw, run.player.pitch) = raw;
    assert!(run.target(&run.host[index]).is_none());
    run.command(Command::FocusFire);
    assert_eq!(party(&run).mates[0].focus.map(|(who, _)| who), Some(id));
    assert_eq!((run.player.yaw, run.player.pitch), raw);
}

#[test]
fn a_wall_blocks_both_the_focus_and_a_station_behind_it() {
    let mut run = two(&[(0, [0., 12., 145.], [8., 5., 0.5], 0.)], &[], [0., 150.], [-2., 149.]);
    run.host.clear();
    let index = run.spawn(Kind::Husk, 0., 134., 0.);
    run.host[index].t = 1.;
    run.player.yaw = 0.;
    run.player.pitch = -0.05;
    run.command(Command::FocusFire);
    assert_eq!(party(&run).mates[0].focus, None);
    run.player.pitch = -0.16;
    run.command(Command::MoveHold);
    assert_eq!(party(&run).mates[0].order, Order::Follow);
}

#[test]
fn a_single_set_down_packet_survives_release_and_duplicates_never_lift() {
    let mut run = patient();
    let charges = party(&run).left();
    run.command(Command::SetDown);
    assert_eq!(casualty(&run), State::Down);
    run.command(Command::Carry);
    run.command(Command::SetDown);
    step(&mut run, false, LIFT_TICKS);
    assert!(run.hauls());
    run.command(Command::SetDown);
    assert_eq!(casualty(&run), State::Lower);
    step(&mut run, false, LOWER_TICKS);
    run.command(Command::SetDown);
    step(&mut run, false, REVIVE_TICKS);
    assert_eq!(casualty(&run), State::Down);
    assert_eq!(party(&run).left(), charges);
}

#[test]
fn even_a_thin_outdoor_wall_blocks_a_lift_and_held_aid() {
    let mut run = two(&[(0, [0., 12., 149.25], [8., 5., 0.1], 0.)], &[], [0., 150.], [0., 148.5]);
    run.host.clear();
    run.drop_mate(0);
    assert!(!run.attends());
    run.command(Command::Carry);
    step(&mut run, true, REVIVE_TICKS);
    assert_eq!(casualty(&run), State::Down);
    run.player.z = 147.5;
    assert!(run.attends());
    run.command(Command::Carry);
    assert_eq!(casualty(&run), State::Lift);
    run.player.z = 150.;
    step(&mut run, false, 1);
    assert_eq!(casualty(&run), State::Down);
}

#[test]
fn holding_a_revive_does_not_switch_to_a_second_closer_casualty() {
    let mut run = patient();
    step(&mut run, true, 12);
    let mut mate = Mate::new(2, field::kits(1)[0], run.soldier, run.player, 1);
    mate.body.x = 0.25;
    run.squad.as_mut().expect("team").mates.push(mate);
    run.drop_mate(1);
    step(&mut run, true, REVIVE_TICKS - 12);
    assert!(party(&run).mates[0].up());
    assert_eq!(party(&run).mates[1].fall.expect("other").state(), State::Down);
}

#[test]
fn redirect_a_responder_to_carry_before_but_never_during_a_revive() {
    let mut run = patient();
    let mut mate = Mate::new(2, field::kits(1)[0], run.soldier, run.player, 1);
    mate.body.x = 1.5;
    run.squad.as_mut().expect("team").mates.push(mate);
    run.command(Command::Revive);
    let mut early = run.clone();
    early.command(Command::Evacuate);
    step(&mut early, false, LIFT_TICKS + 2);
    assert_eq!(casualty(&early), State::Carry);
    step(&mut run, false, 2);
    run.command(Command::Evacuate);
    assert!(!party(&run).mates[1].evacuate);
    step(&mut run, false, REVIVE_TICKS);
    assert!(party(&run).mates[0].up());
}

#[test]
fn a_follow_order_cancels_an_unfinished_ai_lift_at_once() {
    let mut run = patient();
    let mut mate = Mate::new(2, field::kits(1)[0], run.soldier, run.player, 1);
    mate.body.x = 1.5;
    run.squad.as_mut().expect("team").mates.push(mate);
    run.command(Command::Evacuate);
    step(&mut run, false, 2);
    assert_eq!(casualty(&run), State::Lift);
    run.command(Command::Follow);
    step(&mut run, false, 1);
    assert_eq!(casualty(&run), State::Down);
    assert!(!party(&run).busy(2));
}

#[test]
fn aid_takes_the_short_detour_even_within_one_metre_and_a_nearer_leader() {
    let mut run = two(&[(0, [0., 12., 149.5], [4., 5., 0.1], 0.)], &[], [2., 151.], [0., 149.]);
    run.host.clear();
    run.drop_mate(0);
    let mut mate = Mate::new(2, field::kits(1)[0], run.soldier, run.player, 1);
    (mate.body.x, mate.body.z) = (0., 150.);
    run.squad.as_mut().expect("team").mates.push(mate);
    run.command(Command::Revive);
    let mut around = false;
    for _ in 0..600 {
        run.host.clear();
        run.tick(&Input::default());
        let _ = run.drain();
        let mate = &party(&run).mates[1];
        around |= mate.body.x.abs() >= 2.;
        if party(&run).mates[0].up() {
            break;
        }
    }
    assert!(around && party(&run).mates[0].up(), "helper ended at {:?}", party(&run).mates[1].at());
}

#[test]
fn one_soldier_hidden_by_a_wall_or_on_another_deck_does_not_take_the_whole_order() {
    let mut run = two(&[(0, [0., 12., 145.], [8., 5., 0.5], 0.)], &[], [0., 150.], [0., 140.]);
    (run.player.yaw, run.player.pitch) = (0., 0.);
    assert_eq!(run.pointed(), None);
    run.squad.as_mut().expect("team").mates[0].body.z = 148.;
    assert_eq!(run.pointed(), Some(1));
    run.squad.as_mut().expect("team").mates[0].body.motion.height += 3.2;
    assert_eq!(run.pointed(), None);
}

/// A patient by the player, and one recruit on their feet at `x`.
fn with_helper(x: f64) -> Run {
    let mut run = patient();
    let mut mate = Mate::new(2, field::kits(1)[0], run.soldier, run.player, 1);
    mate.body.x = x;
    run.squad.as_mut().expect("team").mates.push(mate);
    run
}

#[test]
fn the_last_recruit_standing_sets_a_patient_down_to_revive_their_commander() {
    let mut run = with_helper(1.5);
    let charges = party(&run).left();
    run.command(Command::Evacuate);
    step(&mut run, false, LIFT_TICKS + 10);
    assert!(party(&run).carries(2));
    run.drop_player();
    step(&mut run, false, LOWER_TICKS + REVIVE_TICKS + 60);
    assert!(party(&run).down.is_none(), "nobody else can help and the player cannot order it");
    assert_eq!(party(&run).left(), charges - 1);
    assert_eq!(casualty(&run), State::Down);
}

#[test]
fn a_carry_order_never_takes_over_a_revive_the_player_let_go_of() {
    let mut run = with_helper(6.);
    let charges = party(&run).left();
    run.command(Command::Evacuate);
    step(&mut run, true, 90);
    assert_eq!(casualty(&run), State::Revive);
    step(&mut run, false, LIFT_TICKS + 5);
    assert!(party(&run).carries(2), "{:?}", casualty(&run));
    assert_eq!(party(&run).left(), charges);
}

#[test]
fn a_visiting_medic_covers_a_nearby_commander_and_has_no_personal_cargo() {
    use crate::soldier::Role;
    let mut run = two(&[], &[], [0., 150.], [3., 150.]);
    let mut medic = Mate::new(2, field::kits(1)[0], run.soldier, run.player, 1);
    medic.body.x = 3.2;
    medic.soldier.role = Some(Role::Medic);
    run.squad.as_mut().expect("squad").mates.push(medic);
    assert!(run.own_pack(0) && run.own_pack(1) && !run.own_pack(2));
    run.drop_player();
    step(&mut run, false, 1);
    assert_eq!(party(&run).mates[1].errand, Some(0));
    assert!(party(&run).mates[0].errand.is_none());
}

#[test]
fn last_stand_uses_the_relief_body_without_granting_an_inventory() {
    use crate::soldier::Role;
    let mut run = two(&[], &[], [0., 150.], [3., 150.]);
    run.profile.armory = Some(field::kits(1)[0]);
    let squad = run.squad.as_mut().expect("squad");
    squad.mates[0].soldier.role = Some(Role::Scout);
    squad.charges = 0;
    run.player.hp = 0.;
    run.drop_player();
    run.take_over(1);
    assert_eq!(run.soldier.role, Some(Role::Scout));
    assert_eq!(run.pack_pad(), None);
    assert!(run.own_pack(0));
    assert!(!run.own_pack(1));
}

#[test]
fn a_live_reinforcement_keeps_the_body_and_cannot_claim_the_hosts_crew_in_last_stand() {
    use crate::profile::Profile;
    use crate::soldier::{Role, Soldier};
    use crate::tables::Gun;
    use crate::worlds::Worlds;

    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).expect("a sortie");
    let mut profile = Profile::new_file();
    profile.starter = Some(Gun::Jovian);
    let kit = field::kits(1)[0];
    let commander = Commander { profile, kit: Some(kit), options: Options::default() };
    let mut soldiers = vec![Soldier::default(); 3];
    soldiers[1].role = Some(Role::Medic);
    let manifest = Manifest {
        commanders: vec![commander.clone(), commander],
        mates: vec![(0, kit)],
        soldiers,
        cargo: None,
        worlds: Worlds::default(),
        minds: Default::default(),
    };
    let mut run = Run::company(land, sortie, &manifest, 7).expect("a Company");
    let idle = Input { held: crate::Held::default(), look: None, acts: vec![] };
    run.tick_company([Some(&idle), None, None, None]);
    assert!(run.result_json().contains(r#""joinable":2"#));
    let medic = &mut run.squad.as_mut().expect("squad").mates[0];
    medic.body.hp = 63.;
    medic.rounds = 2;
    run.tick_company([Some(&idle), Some(&idle), None, None]);
    assert!(!run.result_json().contains("joinable"));
    run.as_commander(1, |guest| {
        assert_eq!(guest.soldier.role, Some(Role::Medic));
        assert_eq!(guest.player.hp, 63.);
        assert_eq!(guest.rounds(kit.foundry()), Some(2));
        assert_eq!(guest.pack_pad(), None);
        assert!(!guest.own_pack(2));
    });
    run.tick_company([Some(&idle), None, None, None]);
    assert!(run.result_json().contains(r#""joinable":2"#));
    run.squad.as_mut().expect("squad").charges = 0;
    assert!(!run.result_json().contains("joinable"));
    assert_eq!(party(&run).held_for(1, 2, 20.), None);
    assert_eq!(party(&run).held_for(0, 2, 20.), Some(0.));
}

#[test]
fn a_spare_pad_neither_takes_orders_nor_dismisses_its_own_rescue() {
    use crate::soldier::Role;
    let mut run = with_helper(2.);
    let mate = &mut run.squad.as_mut().expect("team").mates[1];
    mate.soldier.role = Some(Role::Medic);
    for order in [Command::Revive, Command::Evacuate] {
        run.command(order);
        assert_eq!(party(&run).mates[1].errand, None);
    }
    run.squad.as_mut().expect("team").mates[1].errand = Some(1);
    for order in [Command::Follow, Command::HoldPosition, Command::Regroup] {
        run.command(order);
        let mate = &party(&run).mates[1];
        assert_eq!(mate.errand, Some(1));
        assert_eq!(mate.order, Order::Follow);
    }
}

#[test]
fn a_visitor_loads_the_cell_then_heads_for_the_exit_independently_of_the_player() {
    use crate::soldier::Role;
    let mut run = two(&[], &[], [-22., 150.], [-10., 150.]);
    run.host.clear();
    let squad = run.squad.as_mut().expect("team");
    squad.mates[0].soldier.role = Some(Role::Gunner);
    let mut other = run.clone();
    other.player.x = -50.;
    other.player.motion.low = true;
    other.player.vx = -6.;
    run.command(Command::HoldPosition);
    assert_eq!(party(&run).mates[0].order, Order::Follow);
    for game in [&mut run, &mut other] {
        step(game, false, 240);
        let mate = &party(game).mates[0];
        assert!(!mate.body.motion.low);
        assert!(!game.laden(), "the player's own hands are empty");
    }
    assert_eq!(party(&run).mates[0].at(), party(&other).mates[0].at());
    step(&mut run, false, 1200);
    let Some(Operation::Sortie(sortie)) = run.operation.as_deref() else { panic!("a sortie") };
    assert!(sortie.chores(0, false).is_empty(), "the only job is done");
    run.operation.as_mut().expect("mission").exit_mut().unlock();
    step(&mut run, false, 540);
    let mate = &party(&run).mates[0];
    assert!(apart(mate.at(), field::EXIT) < crate::extraction::CIRCLE);
    assert_eq!(run.operation.as_ref().expect("mission").exit().phase, crate::extraction::Phase::Ready);
}

#[test]
fn a_visiting_scout_heads_for_a_distant_open_post_while_the_player_stays_at_landing() {
    use crate::conquest::tests::{deployed, land, orders};
    use crate::soldier::Role;
    let mut run = deployed(&mut land(42), &orders(42, 1, true));
    run.muster(&Kits { mates: field::kits(1), ..Kits::default() });
    run.host.clear();
    run.squad.as_mut().expect("team").mates[0].soldier.role = Some(Role::Scout);
    let before = party(&run).mates[0].at();
    let Some(Operation::Conquest(fight)) = run.operation.as_deref() else { panic!("Conquest") };
    let post = fight.relief_post(before, f64::INFINITY).expect("an open post");
    assert!(apart(before, post) > 60.);
    step(&mut run, false, 360);
    let after = party(&run).mates[0].at();
    assert!(apart(after, post) + 15. < apart(before, post), "{before:?} -> {after:?} toward {post:?}");
}

#[test]
fn mixed_squads_send_group_marks_to_recruits_only() {
    let mut run = two(&[], &[], [0., 150.], [-2., 149.]);
    run.muster(&Kits { mates: field::kits(2), ..Kits::default() });
    run.host.clear();
    run.squad.as_mut().expect("team").mates[0].soldier.role = Some(crate::soldier::Role::Scout);
    run.player.yaw = 0.;
    run.player.pitch = -0.16;
    run.command(Command::MoveHold);
    let foe = run.spawn(Kind::Husk, 0., 134., 0.);
    run.host[foe].t = 1.;
    run.player.pitch = -0.05;
    run.command(Command::FocusFire);
    let mates = &party(&run).mates;
    assert!(matches!(mates[1].order, Order::Hold(_)));
    assert_eq!(mates[1].focus.map(|mark| mark.0), Some(run.host[foe].id));
    assert_eq!(mates[0].order, Order::Follow);
    assert!(mates[0].focus.is_none());
}
