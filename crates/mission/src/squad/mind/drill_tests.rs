//! Identical worlds with just the learned instruction or its trigger changed.
use super::{Kind, Order, Run, field, field_with, first, spawn, step};
use crate::Input;
use crate::soldier::{Drill, Responder, Response, Role, Signal, Soldier, Style, Tactics};
use alloc::format;

fn train(run: &mut Run, rule: Drill) {
    let mate = &mut run.squad.as_mut().expect("team").mates[0];
    mate.soldier.role = Some(Role::Scout);
    mate.soldier.tactics = Some(Tactics {
        priority: 0,
        plans: [0; 3],
        style: Style::Steady,
        caution: 50,
        resolve: 50,
        rescue: 50,
        focus: 50,
        drill: Some(rule),
    });
}

fn rescue(by: Responder, first: Option<Response>) -> Drill {
    Drill { when: Signal::Down, act: Response::Rescue, by, first }
}

fn rule(when: Signal, act: Response) -> Drill {
    Drill { when, act, by: Responder::Any, first: None }
}

fn applied(run: &Run) -> bool {
    run.result_json().contains("\"drilled\":2")
}

#[test]
fn a_drill_is_frozen_and_limited_to_field_instructions_on_visiting_pads() {
    let read = |role: &str, drill: &str| {
        let raw = format!(
            r#"{{"drills":[],"bionics":[],"effects":[],"skill":"","habit":"","conditioning":"","handling":"",
                "role":"{role}","tactics":{{"style":"Support","caution":43,"resolve":66,"rescue":83,"focus":21,"drill":{drill}}}}}"#
        );
        Soldier::read(&crate::json::parse(&raw).expect("manifest")).expect("issued soldier").tactics
    };
    // Cross-check every tuple accepted by the player-facing grammar, including the
    // conditional branch. A malformed rule must never become a different action.
    let mut learned_count = 0;
    for when in ["down", "pinned", "separated", "extract"] {
        for act in ["rescue", "cover", "regroup", "flank", "hold", "push"] {
            for by in ["any", "medic", "nearest"] {
                for then in ["none", "cover", "regroup"] {
                    let raw = format!(r#"{{"when":"{when}","act":"{act}","by":"{by}","then":"{then}"}}"#);
                    let accepted = read("Scout", &raw).is_some_and(|plan| plan.drill.is_some());
                    let expected = match act {
                        "rescue" => when == "down",
                        "push" | "flank" if when == "down" => false,
                        _ => by == "any" && then == "none",
                    };
                    assert_eq!(accepted, expected, "{raw}");
                    learned_count += usize::from(accepted);
                }
            }
        }
    }
    assert_eq!(learned_count, 27);
    let learned = r#"{"when":"down","act":"rescue","by":"nearest","then":"cover"}"#;
    assert_eq!(read("Scout", learned).expect("order").drill, Some(rescue(Responder::Nearest, Some(Response::Cover))));
    assert!(read("", learned).is_none());
    for bad in [
        r#"{"when":"down","act":"push","by":"any","then":"none"}"#,
        r#"{"when":"down","act":"cover","by":"medic","then":"none"}"#,
        r#"{"when":"down","act":"rescue","by":"nearest","then":"cover","source":"player"}"#,
        r#"{"when":"extract","act":"rescue","by":"any","then":"none"}"#,
        r#"{"when":"unknown","act":"hold","by":"any","then":"none"}"#,
        r#"{"when":"pinned","act":"flank","by":"any","then":"regroup"}"#,
    ] {
        assert!(read("Medic", bad).is_none(), "{bad}");
    }
}

#[test]
fn a_taught_rescue_dispatches_one_helper_then_the_ordinary_clock_spends_one_charge() {
    let mut base = field_with(&[], 2);
    base.player.z = 150.;
    base.squad.as_mut().expect("squad").mates[1].soldier.role = Some(Role::Medic);
    for (by, expected) in [(Responder::Nearest, 0), (Responder::Medic, 1), (Responder::Any, 0)] {
        let mut run = base.clone();
        train(&mut run, rescue(by, None));
        let charges = run.squad.as_ref().expect("squad").left();
        assert!(!applied(&run));
        run.drop_player();
        step(&mut run, 1);
        let team = &run.squad.as_ref().expect("squad").mates;
        assert_eq!(team[expected].errand, Some(0));
        assert_eq!(team[1 - expected].errand, None);
        assert!(applied(&run));
        step(&mut run, 460);
        let squad = run.squad.as_ref().expect("squad");
        assert!(squad.down.is_none());
        assert_eq!(squad.left(), charges - 1);
    }
    train(&mut base, rescue(Responder::Medic, None));
    base.squad.as_mut().expect("squad").mates[1].body.x = 17.;
    base.drop_player();
    step(&mut base, 1);
    assert_eq!(first(&base).errand, Some(0), "do not wait for a faraway medic");
}

#[test]
fn a_pinned_responder_fires_first_then_still_reaches_the_casualty() {
    let mut base = field_with(&[], 2);
    (base.player.x, base.player.z) = (-7., 150.);
    let enemy = spawn(&mut base, Kind::Husk, [0., 144.]);
    let mate = &mut base.squad.as_mut().expect("squad").mates[0];
    mate.mind.target = Some(base.host[enemy].id);
    mate.hurt = 1.;
    let mut fingerprints = alloc::vec::Vec::new();
    for first_action in [None, Some(Response::Cover), Some(Response::Regroup)] {
        let mut run = base.clone();
        train(&mut run, rescue(Responder::Nearest, first_action));
        assert!(!fingerprints.contains(&run.fingerprint()));
        fingerprints.push(run.fingerprint());
        run.drop_player();
        let before = first(&run).rounds;
        step(&mut run, 30);
        let responder = first(&run);
        match first_action {
            None => assert!(responder.body.x < -0.5),
            Some(Response::Cover) => {
                assert!(responder.rounds < before);
                assert!(responder.body.x.abs() < 0.2);
            }
            _ => assert!(responder.body.x > 0.5),
        }
        run.host.clear();
        step(&mut run, 520);
        assert!(run.squad.as_ref().expect("team").down.is_none());
    }
}

#[test]
fn an_idle_crew_never_spends_a_charge_on_an_ai_casualty_just_because_it_was_taught() {
    let mut run = field_with(&[], 2);
    train(&mut run, rescue(Responder::Nearest, None));
    run.drop_mate(1);
    let charges = run.squad.as_ref().expect("squad").left();
    step(&mut run, 220);
    assert_eq!(run.squad.as_ref().expect("squad").left(), charges);
    assert!(first(&run).errand.is_none());
    assert!(!applied(&run));
}

#[test]
fn a_pinned_drill_needs_both_an_active_target_and_a_recent_hit_and_yields_to_a_mark() {
    let mut run = field_with(&[], 1);
    train(&mut run, rule(Signal::Pinned, Response::Hold));
    let id = spawn(&mut run, Kind::Husk, [0., 144.]);
    let target = run.host[id].id;
    let mut squad = run.squad.take().expect("team");
    squad.mates[0].hurt = 1.;
    squad.goal(&run, 0, None);
    assert!(!squad.tallies[1].drilled);
    squad.mates[0].hurt = 0.;
    squad.mates[0].mind.target = Some(target);
    squad.goal(&run, 0, None);
    assert!(!squad.tallies[1].drilled);
    squad.mates[0].hurt = 1.;
    squad.mates[0].focus = Some((target, 4.));
    squad.goal(&run, 0, None);
    assert!(!squad.tallies[1].drilled);
    squad.mates[0].focus = None;
    assert_eq!(squad.goal(&run, 0, None).at, squad.mates[0].at());
    assert!(squad.tallies[1].drilled);
}

#[test]
fn separated_soldiers_respond_to_their_own_training_without_disobeying_a_hold() {
    let mut base = field_with(&[], 1);
    base.player.z = 150.;
    let mut paths = alloc::vec::Vec::new();
    for act in [Response::Regroup, Response::Flank, Response::Hold, Response::Push, Response::Cover] {
        let mut run = base.clone();
        train(&mut run, rule(Signal::Separated, act));
        step(&mut run, 1);
        assert!(!applied(&run));
        run.player.x = -10.;
        let mut held = run.clone();
        held.squad.as_mut().expect("squad").mates[0].order = Order::Hold([0., 12., 150.]);
        step(&mut held, 12);
        assert!(!applied(&held));
        step(&mut run, 25);
        assert!(applied(&run));
        let here = first(&run).at();
        assert!(!paths.contains(&here), "{act:?} followed an identical path to another response at {here:?}");
        paths.push(here);
    }
}

#[test]
fn an_exit_drill_waits_for_the_call_and_yields_to_the_final_boarding_order() {
    let mut run = field_with(&[], 1);
    train(&mut run, rule(Signal::Extract, Response::Regroup));
    let mut squad = run.squad.take().expect("team");
    run.operation.as_mut().expect("mission").exit_mut().unlock();
    squad.goal(&run, 0, None);
    assert!(!squad.tallies[1].drilled);
    run.operation.as_mut().expect("mission").exit_mut().call();
    let vehicle = [3., 149.];
    assert_eq!(squad.goal(&run, 0, Some(vehicle)).at, vehicle);
    assert!(!squad.tallies[1].drilled);
    let goal = squad.goal(&run, 0, None);
    assert!(squad.tallies[1].drilled);
    assert_eq!(goal.at, field::EXIT);
    run.operation.as_mut().expect("mission").exit_mut().tick(100.);
    let aboard = squad.goal(&run, 0, None);
    assert!(aboard.bent && aboard.hurry);
    assert_ne!(aboard.at, field::EXIT);
}

#[test]
fn company_replays_match_and_controlled_soldiers_never_claim_a_lesson() {
    let mut run = crate::squad::tests::two_commanders();
    run.host.clear();
    let idle = Input::default();
    train(&mut run, rule(Signal::Separated, Response::Regroup));
    let mate = &mut run.squad.as_mut().expect("squad").mates[0];
    mate.body.x = run.player.x + 14.;
    mate.body.z = run.player.z;
    for _ in 0..5 {
        run.tick_company([Some(&idle), Some(&idle), None, None]);
    }
    assert!(!applied(&run));
    let mut replay = run.clone();
    for game in [&mut run, &mut replay] {
        for _ in 0..20 {
            game.tick_company([Some(&idle), None, None, None]);
        }
        assert!(applied(game));
    }
    assert_eq!(run.fingerprint(), replay.fingerprint());
}

#[test]
fn a_learned_regroup_cannot_keep_a_visitor_in_the_players_formation() {
    let mut run = field_with(&[], 1);
    run.player.x = -20.;
    run.player.z = 150.;
    train(&mut run, rule(Signal::Separated, Response::Regroup));
    step(&mut run, 60);
    assert!(applied(&run));
    assert!(first(&run).body.x < -3., "respond to the separation");
    step(&mut run, 600);
    assert!(first(&run).body.x > 0., "resume the objective across the field");
}
