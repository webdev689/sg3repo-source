//! R7 exercises the actual roster, two-step field choices, player turns and debrief.
use super::{DT, Kind, Order, Run, apart, field_with, first, pick, spawn, step};
use crate::Input;
use crate::soldier::{Drill, Responder, Response, Role, Signal, Soldier, Style, Tactics};
use alloc::format;

const AUTO: u32 = 1 << 12;
const SEPARATED: u32 = 2;
const HOLD_REGROUP: u32 = SEPARATED | SEPARATED << 6 | 1 << 12 | 3 << 15;

fn issue(run: &mut Run, plan: u32) {
    let mate = &mut run.squad.as_mut().expect("squad").mates[0];
    mate.soldier.role = Some(Role::Scout);
    mate.soldier.tactics = Some(Tactics {
        priority: 0,
        plans: [plan, 0, 0],
        style: Style::Steady,
        caution: 50,
        resolve: 50,
        rescue: 50,
        focus: 50,
        drill: None,
    });
}

fn apart_from_leader() -> Run {
    let mut run = field_with(&[], 1);
    run.player.z = 150.;
    run.player.x = -11.;
    issue(&mut run, HOLD_REGROUP);
    run
}

fn sample(run: &Run, pad: usize) -> u32 {
    run.squad.as_ref().expect("squad").tallies[pad].sample
}

#[test]
fn packed_rules_reject_unmatched_bits_invalid_actions_and_dual_issues() {
    let read = |fields: &str| {
        let raw = format!(
            r#"{{"drills":[],"bionics":[],"effects":[],"skill":"","habit":"","conditioning":"","handling":"",
                "role":"Scout","tactics":{{"style":"Support","caution":43,"resolve":66,"rescue":83,"focus":21,{fields}}}}}"#
        );
        Soldier::read(&crate::json::parse(&raw).expect("manifest")).expect("soldier").tactics
    };
    let right = format!(r#""plan":{HOLD_REGROUP},"priority":7"#);
    assert_eq!(read(&right).expect("valid").plans[0], HOLD_REGROUP);
    assert_eq!(read(&right).expect("valid").priority, 7);
    let second = 54527;
    let third = 51007;
    let triple = format!(r#"{right},"backup":{second},"reserve":{third}"#);
    assert_eq!(read(&triple).expect("three different gates").plans, [HOLD_REGROUP, second, third]);
    for bad in [
        &format!(r#""backup":{second}"#),
        &format!(r#"{right},"reserve":{third}"#),
        &format!(r#"{right},"backup":{HOLD_REGROUP}"#),
        &format!(r#"{right},"backup":{second},"reserve":38143"#),
        &format!(r#"{right},"backup":{second},"reserve":-1"#),
        r#""priority":0"#,
        r#""priority":8"#,
        r#""priority":"1""#,
        r#""plan":1.5"#,
        r#""plan":null"#,
        r#""plan":-1"#,
        &format!(r#"{right},"drill":{{"when":"extract","act":"hold","by":"any","then":"none"}}"#),
    ] {
        assert!(read(bad).is_none(), "{bad}");
    }
    for command in [0, HOLD_REGROUP ^ 2, HOLD_REGROUP | (1 << 6), HOLD_REGROUP | (1 << 18)] {
        assert!(read(&format!(r#""plan":{command}"#)).is_none());
    }
    for first in 0..8 {
        for second in 0..8 {
            let plan = 1 | first << 12 | second << 15;
            let expected = (1..=5).contains(&first) && (1..=5).contains(&second);
            assert_eq!(read(&format!(r#""plan":{plan}"#)).is_some(), expected);
        }
    }
}

#[test]
fn hold_then_regroup_changes_course_and_returns_one_local_result() {
    let mut run = apart_from_leader();
    let origin = first(&run).at();
    let mut replay = run.clone();
    step(&mut run, 90);
    assert_eq!(sample(&run, 1), 0);
    assert_eq!(first(&run).at(), origin);
    step(&mut run, 179);
    assert_eq!(sample(&run, 1), 0);
    assert!(apart(first(&run).at(), [-11., 150.]) < 8.);
    step(&mut run, 1);
    step(&mut replay, 270);
    let word = sample(&run, 1);
    assert_eq!(word & 0x1fffff, SEPARATED | 1 << 6 | 3 << 9 | AUTO);
    assert!((1..=5).contains(&((word >> 21) & 15)));
    assert_eq!(word >> 28, 1);
    assert_eq!(run.fingerprint(), replay.fingerprint());
    assert!(!run.result_json().contains("drilled"));
    assert!(run.result_json().contains(&format!(r#""sample":{word}"#)));
    run.player.x = -25.;
    step(&mut run, 6);
    assert_eq!(sample(&run, 1), word);
}

#[test]
fn explicit_order_does_not_complete_a_half_attempt_and_a_failed_follow_up_counts() {
    let mut run = apart_from_leader();
    step(&mut run, 50);
    let mut fallen = run.clone();
    fallen.drop_mate(0);
    assert_eq!(sample(&fallen, 1), 0);
    step(&mut run, 45);
    let mut held = run.clone();
    held.squad.as_mut().expect("team").mates[0].order = Order::Hold([0., 12., 150.]);
    step(&mut held, 185);
    assert_eq!(sample(&held, 1), 0);
    run.drop_mate(0);
    assert_eq!(sample(&run, 1) & (AUTO | 1 << 13 | 1 << 15), AUTO | 1 << 13 | 1 << 15);
}

#[test]
fn human_observation_needs_a_visible_autonomous_witness_for_the_whole_window() {
    let mut run = apart_from_leader();
    run.player.hp = 45.;
    run.player.yaw = 0.;
    run.player.vx = 4.;
    run.squad.as_mut().expect("team").mates[0].order = Order::Hold([0., 12., 150.]);
    for _ in 0..90 {
        run.player.x += 4. * DT;
        step(&mut run, 1);
    }
    let mut interrupted = run.clone();
    interrupted.squad.as_mut().expect("team").mates[0].body.x = 47.;
    step(&mut interrupted, 1);
    interrupted.squad.as_mut().expect("team").mates[0].body.x = 0.;
    step(&mut interrupted, 179);
    assert_eq!(sample(&interrupted, 0), 0);
    run.player.vx = 0.;
    run.count_round(None);
    step(&mut run, 180);
    let word = sample(&run, 0);
    assert_eq!(word & 0x1fffff, 34 | 3 << 6 | 2 << 9 | 2 << 17);
    assert_eq!(sample(&run, 1), 0);
    assert_eq!(word >> 25 & 7, 0, "a round does not imply a hit");
}

#[test]
fn a_wall_and_ordinary_recruits_cannot_supply_observations() {
    for wall in [false, true] {
        let solids = [(0, [-5., 11., 150.], [1., 12., 12.], 0.)];
        let mut run = field_with(if wall { &solids } else { &[] }, 1);
        if wall {
            issue(&mut run, 0);
        }
        run.player.x = -12.;
        run.player.z = 150.;
        run.hurt = 1.;
        let mut squad = run.squad.take().expect("team");
        for _ in 0..280 {
            run.t += DT;
            squad.observe(&run);
        }
        assert_eq!(squad.tallies[0].sample, 0);
    }
}

#[test]
fn local_regroup_uses_continuous_control_and_distinguishes_timeout_from_interruption() {
    let mut run = apart_from_leader();
    let orders = run.squad.as_mut().expect("team").mates[0].soldier.tactics.as_mut().expect("orders");
    orders.plans = [0; 3];
    orders.drill = Some(Drill { when: Signal::Separated, act: Response::Regroup, by: Responder::Any, first: None });
    let mut stalled = run.clone();
    let mut team = stalled.squad.take().expect("team");
    for _ in 0..271 {
        stalled.t += DT;
        team.goal(&stalled, 0, None);
    }
    assert_eq!(team.tallies[1].regrouped, Some(false));
    step(&mut run, 5);
    let mut interrupted = run.clone();
    interrupted.squad.as_mut().expect("team").mates[0].order = Order::Hold([0., 12., 150.]);
    step(&mut interrupted, 2);
    interrupted.squad.as_mut().expect("team").mates[0].order = Order::Follow;
    interrupted.player.x = -3.;
    step(&mut interrupted, 2);
    assert!(!interrupted.result_json().contains("regrouped"));
    step(&mut run, 95);
    assert!(run.result_json().contains(r#""regrouped":true"#));
    assert_eq!(sample(&run, 1), 0);
}

#[test]
fn a_target_preference_changes_a_close_choice_but_cannot_override_a_mark() {
    let mut run = field_with(&[], 1);
    issue(&mut run, 0);
    let near = spawn(&mut run, Kind::Husk, [0., 144.]);
    let far = spawn(&mut run, Kind::Skitter, [1., 143.8]);
    assert_eq!(pick(&run), Some(near));
    let orders = run.squad.as_mut().expect("team").mates[0].soldier.tactics.as_mut().expect("orders");
    orders.priority = 1;
    assert_eq!(pick(&run), Some(far));
    run.squad.as_mut().expect("team").mates[0].focus = Some((run.host[near].id, 10.));
    assert_eq!(pick(&run), Some(near));
}

#[test]
fn the_ai_cannot_finish_a_sequence_as_a_human_or_resume_at_phase_two() {
    let mut run = crate::squad::tests::two_commanders();
    run.host.clear();
    issue(&mut run, HOLD_REGROUP);
    let mate = &mut run.squad.as_mut().expect("team").mates[0];
    mate.body.x = run.player.x + 11.;
    mate.body.z = run.player.z;
    let idle = Input::default();
    let some = [Some(&idle), Some(&idle), None, None];
    let away = [Some(&idle), None, None, None];
    for _ in 0..86 {
        run.tick_company(away);
    }
    run.tick_company(some);
    let mut replay = run.clone();
    for current in [&mut run, &mut replay] {
        for _ in 0..188 {
            current.tick_company(away);
        }
        assert_eq!(sample(current, 1), 0);
        for _ in 0..82 {
            current.tick_company(away);
        }
        assert_eq!(sample(current, 1) & AUTO, AUTO, "{}", current.result_json());
    }
    assert_eq!(run.fingerprint(), replay.fingerprint());
}

#[test]
fn all_twenty_five_pairs_execute_on_the_matched_experiments_initial_conditions() {
    // Under fire + separated + visible enemy (19). The same uncovered position and
    // stationary Husk confront every pair, including the Voss rally and screen cases.
    let mut base = apart_from_leader();
    spawn(&mut base, Kind::Husk, [0., 143.]);
    base.squad.as_mut().expect("team").mates[0].hurt = 1.;
    for opening in 1..=5 {
        for closing in 1..=5 {
            let mut run = base.clone();
            let plan = 63 | (19 << 6) | (opening << 12) | (closing << 15);
            issue(&mut run, plan);
            step(&mut run, 270);
            let word = sample(&run, 1);
            assert_eq!(word & 8191, AUTO | 19 | opening << 6 | closing << 9, "{plan} {}", run.result_json());
            if opening == 1 && closing == 1 {
                assert_eq!(plan, 38143);
                assert_eq!(word >> 25 & 7, 2, "actual hits on the Husk");
            }
        }
    }
}

#[test]
fn the_first_matching_gate_stays_selected_when_the_opening_changes_the_scene() {
    let base = apart_from_leader();
    let never = 38143;
    let reserve = 63 | (2 << 6) | (3 << 12) | (1 << 15);
    let calm = 63 | (5 << 12) | (5 << 15);
    for (plans, response) in [
        ([never, calm, reserve], 3 | 1 << 3),
        ([never, reserve, HOLD_REGROUP], 3 | 1 << 3),
        ([HOLD_REGROUP, reserve, calm], 1 | 3 << 3),
    ] {
        let mut run = base.clone();
        run.squad.as_mut().expect("team").mates[0].soldier.tactics.as_mut().expect("orders").plans = plans;
        step(&mut run, 270);
        let word = sample(&run, 1);
        assert_eq!(word & 8191, AUTO | SEPARATED | response << 6);
        assert_eq!(word & (1 << 14), 0);
    }
}

#[test]
fn observers_identify_the_equipped_frame_and_the_enemy_only_after_a_real_hit() {
    use crate::armory::Loadout;
    use crate::parts::Action;
    use crate::tables::Gun;
    let mut run = apart_from_leader();
    run.outfit(Loadout::new(Gun::Jovian, 6, 0).expect("shotgun"));
    run.player.yaw = 0.;
    run.player.pitch = 0.;
    run.t = 1.;
    run.pose(Action::Idle);
    let threat = spawn(&mut run, Kind::Husk, [-11., 145.]);
    run.shoot();
    assert!(run.host[threat].hp < 99.);
    // As in the Company turn, the player's shot is taken before the nearby AI watches.
    run.tick_squad(false, DT);
    step(&mut run, 269);
    let word = sample(&run, 0);
    assert_eq!(word & 16, 16);
    assert_eq!(word >> 6 & 7, 2);
    assert_eq!(word >> 25 & 7, 2);
    assert_eq!(word >> 21 & 15, 4);
    assert_eq!(word >> 17 & 15, 2);
    assert_eq!(word >> 28, 1);
}
