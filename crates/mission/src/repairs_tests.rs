use super::*;
use crate::tables::{Gun, Step};
use crate::vehicle::Frame;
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
    assert!((second - Frame::Panther.hull() * RATE).abs() < 0.2, "{second} in a second");
    assert!(run.tool.unwrap().raised());
    assert!(hold(&mut run, &Held::default(), 60).abs() < 1e-9);
    assert!(!run.tool.unwrap().raised(), "put away again");
}

#[test]
fn it_never_mends_past_a_whole_hull_or_a_wreck_or_out_of_reach() {
    let mut run = beside(true);
    hold(&mut run, &working(), 60 * 30);
    assert!((run.vehicles[0].hp - Frame::Panther.hull()).abs() < 1e-9);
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

#[test]
fn it_waits_for_a_reload() {
    let mut run = beside(true);
    run.action = Action::Reload;
    assert!(hold(&mut run, &working(), 120).abs() < 1e-9);
    run.action = Action::Idle;
    assert!(hold(&mut run, &working(), 120) > 1.);
}

/// What the utility slot shows, as the page reads it.
fn slot(run: &Run) -> &'static str {
    let mut text = crate::json::Text::default();
    let mut out = Writer::new(&mut text);
    out.open("", "{");
    run.write_utility(&mut out);
    out.close("}");
    ["repairTool", "medkit"].into_iter().find(|kind| text.0.contains(kind)).unwrap_or("nothing")
}

#[test]
fn the_slot_shows_the_tool_from_the_moment_it_is_carried_and_a_patch_that_would_heal_before_it() {
    let mut run = beside(true);
    assert_eq!(slot(&run), "repairTool");
    run.profile.haul.field.medkit[0] = 1;
    assert_eq!(slot(&run), "repairTool", "nothing to heal");
    run.player.hp = 40.;
    assert_eq!(slot(&run), "medkit");
    hold(&mut run, &working(), 30);
    assert_eq!(slot(&run), "repairTool", "in the hand");
}

#[test]
fn nothing_called_down_lands_inside_a_vehicle() {
    let mut run = beside(true);
    let car = run.vehicles[0];
    for turn in 0..24 {
        run.player.yaw = f64::from(turn) * 0.262;
        for pitch in [-0.6, -0.2, 0.] {
            run.player.pitch = pitch;
            let [x, z] = run.field_target(1);
            let feet = (x - run.player.x).abs() + (z - run.player.z).abs() < 1e-9;
            assert!(feet || !car.covers(x, z, 0.6), "{x:.1}, {z:.1} looking {turn}");
        }
    }
}
