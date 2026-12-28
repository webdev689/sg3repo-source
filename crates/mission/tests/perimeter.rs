//! The same mission polygon in solo and Company, with four metres of real ground beyond each side.
mod common;

use common::country::deployed;
use common::deployed::state;
use common::party::{Party, USE, down, number};
use common::{IDLE, Rig, ticks};
use core::f64::consts::FRAC_PI_2;
use mission::json::Value;
use mission::ordnance::PANTHER;
use mission::{Act, Command, Held};

fn clock(rig: &Rig) -> Option<Value> {
    state(rig).get("returnToArea").cloned()
}

fn wait(rig: &mut Rig, count: usize) {
    for _ in 0..count {
        rig.run.host.clear();
        rig.tick(IDLE);
    }
}

#[test]
fn crossing_keeps_momentum_and_reentry_cancels_the_clock() {
    let mut rig = deployed(7, 1);
    rig.run.player.x = 195.;
    let east = Held { x: 1., ..IDLE };
    rig.ticks(ticks(0.6), east);
    assert!(rig.run.player.x > 196. && rig.run.player.vx > 0.);
    let warning = clock(&rig).expect("past the east line");
    assert!((number(&warning, "bearing") + FRAC_PI_2).abs() < 0.001);
    assert!((9.4..10.).contains(&number(&warning, "left")));
    assert_eq!(number(&warning, "span"), 10.);
    rig.ticks(ticks(1.6), Held { x: -1., ..IDLE });
    assert!(rig.run.player.x < 196. && clock(&rig).is_none());
    (rig.run.player.x, rig.run.player.z) = (198., -198.);
    wait(&mut rig, 1);
    let next = clock(&rig).expect("north-east corner");
    assert!(number(&next, "left") > 9.98);
    assert!((number(&next, "bearing") + 1.5 * FRAC_PI_2).abs() < 0.15);
}

#[test]
fn last_tick_return_wins_and_pause_does_not_count() {
    let mut rig = deployed(7, 1);
    rig.run.player.x = 198.;
    wait(&mut rig, ticks(10.) - 1);
    assert!(number(&clock(&rig).expect("one tick left"), "left") < 0.017);
    rig.run.paused = true;
    let before = clock(&rig);
    wait(&mut rig, 30);
    assert_eq!(before, clock(&rig));
    rig.run.paused = false;
    rig.run.player.x = 195.;
    wait(&mut rig, 1);
    assert!(clock(&rig).is_none() && !rig.run.dead);
    rig.run.player.x = 198.;
    rig.run.options.story = true;
    wait(&mut rig, ticks(10.) - 1);
    assert!(!rig.run.dead);
    wait(&mut rig, 1);
    assert!(rig.run.dead && clock(&rig).is_none());
    assert_eq!(rig.run.ended(), Some(false));
    wait(&mut rig, 60);
    assert_eq!(rig.log.defeats, 1);
}

#[test]
fn each_commander_has_their_own_time_and_a_down_can_be_revived_inside() {
    let mut party = Party::new(2, &[]);
    party.put(1, [198., 20.]);
    party.ticks(4., &[]);
    assert!(party.view(0).get("returnToArea").is_none());
    assert_eq!(number(party.view(1).get("returnToArea").expect("warning"), "left"), 6.);
    party.put(0, [198., 22.]);
    party.ticks(6., &[]);
    assert!(!party.run.dead && down(&party.squad(1)) && !down(&party.squad(0)));
    assert!(party.view(1).get("returnToArea").is_none());
    assert_eq!(number(party.view(0).get("returnToArea").expect("other clock"), "left"), 4.);
    assert!(party.run.result_json().contains("Out of bounds"));
    let [x, z] = party.at(1);
    assert!((192. ..196.).contains(&x));
    let charges = number(&party.squad(0), "charges");
    party.put(0, [x - 1., z]);
    party.tick(&[]);
    assert!(party.until(8., &[(0, USE)], |party| !down(&party.squad(1))));
    assert_eq!(number(&party.squad(0), "charges"), charges - 1.);
    assert!(party.view(1).get("returnToArea").is_none());
    assert_eq!(number(party.view(1).get("soldier").expect("revived"), "downs"), 1.);
}

#[test]
fn dropping_a_cell_outside_leaves_it_within_reach_inside() {
    let mut party = Party::new(2, &[]);
    party.put(1, [2., 150.]);
    party.ticks(1., &[(1, USE)]);
    party.tick(&[]);
    party.put(1, [198., 40.]);
    party.ticks(0.5, &[(1, USE)]);
    let view = party.view(0);
    let Some(Value::Array(jobs)) = view.get("sortie").and_then(|state| state.get("jobs")) else { panic!("jobs") };
    let cell = jobs[0].get("cell").expect("a cell");
    assert!((192. ..196.).contains(&number(cell, "x")));
    assert!((number(cell, "z") - 40.).abs() < 1.);
}

#[test]
fn the_panther_carries_both_clocks_and_getting_out_preserves_time_spent_outside() {
    let mut party = Party::new(2, &[]);
    party.run.support.calls.brought = [PANTHER, 2, 3, 4];
    party.play(&[], &[(0, Act::Call { piece: PANTHER })]);
    party.command(0, Command::Ordnance);
    party.ticks(7., &[]);
    let car = party.run.vehicles[0];
    party.put(0, [car.x - 2.4, car.z]);
    party.put(1, [car.x + 2.4, car.z]);
    party.ticks(0.6, &[(0, USE)]);
    party.command(1, Command::SeatGun);
    party.ticks(1., &[]);
    for seat in 0..2 {
        assert!(party.view(seat).get("ride").is_some());
    }
    party.run.vehicles[0].x = 197.;
    party.ticks(4., &[]);
    let left = |party: &mut Party, seat| number(party.view(seat).get("returnToArea").expect("riding"), "left");
    assert_eq!(left(&mut party, 0), 6.);
    assert_eq!(left(&mut party, 1), 6.);
    party.ticks(1., &[(1, USE)]);
    assert!(party.view(1).get("ride").is_none());
    assert_eq!(left(&mut party, 1), 5.);
    party.put(1, [190., 150.]);
    party.ticks(5., &[]);
    assert!(down(&party.squad(0)) && !down(&party.squad(1)));
    assert!(party.view(0).get("ride").is_none());
    assert_eq!(party.run.vehicles[0].hp, car.hp);
    assert!(party.at(0)[0] < 196.);
}
