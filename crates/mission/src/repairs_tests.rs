use super::*;
use crate::tables::{Gun, Step};
use crate::{Options, Profile};

fn working() -> Held {
    Held { interact: true, ..Held::default() }
}

fn beside(tool: bool) -> Run {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
    run.profile.starter = Some(Gun::Crimson);
    run.start(Step::Repair);
    let car = run.vehicles[0];
    let at = car.point([-2.2, 0., 0.]);
    (run.player.x, run.player.z) = (at[0], at[2]);
    run.tool = tool.then(|| Carried::new(1));
    run
}

fn hold(run: &mut Run, held: &Held, ticks: u32) -> f64 {
    let before = run.vehicles[0].hp;
    for _ in 0..ticks {
        run.mend(held);
    }
    run.vehicles[0].hp - before
}

#[test]
fn it_mends_while_held_beside_a_damaged_machine_and_stops_when_let_go() {
    let mut run = beside(true);
    assert!(run.mendable().is_some());
    assert!(hold(&mut run, &working(), BRACED).abs() < 0.2, "the cutter has to spin up first");
    let second = hold(&mut run, &working(), 60);
    assert!((second - 100. * RATE).abs() < 0.2, "{second} in a second");
    assert!(run.tool.unwrap().raised());
    assert!(hold(&mut run, &Held::default(), 60).abs() < 1e-9);
    assert!(!run.tool.unwrap().raised(), "put away again");
}

#[test]
fn it_never_mends_past_a_whole_hull_or_a_wreck_or_out_of_reach() {
    let mut run = beside(true);
    hold(&mut run, &working(), 60 * 30);
    assert!((run.vehicles[0].hp - 100.).abs() < 1e-9);
    assert!(run.mendable().is_none());
    let mut run = beside(true);
    run.vehicles[0].wrecked = Some(0.);
    assert!(hold(&mut run, &working(), 120).abs() < 1e-9);
    let mut run = beside(true);
    run.player.x -= REACH + 1.;
    assert!(hold(&mut run, &working(), 120).abs() < 1e-9);
}

#[test]
fn it_takes_both_hands_and_the_tool_itself() {
    assert!(hold(&mut beside(false), &working(), 120).abs() < 1e-9, "no tool");
    for busy in [Held { fire: true, ..working() }, Held { aim: true, ..working() }] {
        assert!(hold(&mut beside(true), &busy, 120).abs() < 1e-9, "{busy:?}");
    }
}
