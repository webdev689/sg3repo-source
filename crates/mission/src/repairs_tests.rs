use super::*;
use crate::tables::{Gun, Step};
use crate::vehicle::Frame;
use crate::{Options, Profile};

fn working() -> Held {
    Held { fire: true, ..Held::default() }
}

fn beside(tool: bool) -> Run {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
    run.profile.starter = Some(Gun::Crimson);
    run.start(Step::Repair);
    let car = run.vehicles[0];
    let at = car.point([-2.2, 0., 0.]);
    (run.player.x, run.player.z) = (at[0], at[2]);
    run.tool = tool.then(|| Carried { up: Some(run.t - RAISES), ..Carried::new(1) });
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
    assert!(hold(&mut run, &working(), 21).abs() < 0.2, "the cutter has to spin up first");
    let second = hold(&mut run, &working(), 60);
    assert!((second - Frame::Panther.hull() * RATE).abs() < 0.2, "{second} in a second");
    assert!(hold(&mut run, &Held::default(), 60).abs() < 1e-9);
    assert!(run.tool_up(), "it stays in the hand between two holds");
}

#[test]
fn the_cutter_spins_up_before_it_bites_and_runs_down_once_let_go() {
    let mut run = beside(true);
    let after = |run: &mut Run, held: &Held, ticks| {
        hold(run, held, ticks);
        run.tool.expect("carried")
    };
    let near = |a: f64, b: f64| (a - b).abs() < 1e-9;
    let held = working();
    let rises = after(&mut run, &held, 20);
    assert!(rises.working && rises.advance < BRACE && rises.braced > 0.9 && rises.braced < 1.);
    let bites = after(&mut run, &held, 1);
    assert!(near(bites.advance, BRACE) && near(bites.braced, 1.) && near(bites.rest, 0.));
    let (first, whole) = (bites.spin / BRACE, after(&mut run, &held, 60).spin - bites.spin);
    assert!(first < whole * 0.75 && near(whole, 2.52), "{first} turns a second at first, then {whole}");

    let slows = after(&mut run, &Held::default(), 6);
    assert!(!slows.working && near(slows.advance, 0.) && near(slows.rest, 0.1));
    assert!(near(slows.braced, 2. / 3.) && slows.spin > bites.spin + whole + 0.1, "it runs on as it is lowered");
    let stands = after(&mut run, &Held::default(), 18);
    assert!(near(stands.braced, 0.) && stands.spin > slows.spin);
    assert!(near(after(&mut run, &Held::default(), 60).spin, stands.spin), "it has stopped");
    let again = after(&mut run, &held, 6);
    assert!(near(again.advance, 0.1) && again.braced < 0.3, "it spins up from the start again");

    run.vehicles[0].hp = run.vehicles[0].full;
    let done = after(&mut run, &held, 1);
    assert!(!done.working && near(done.advance, 0.), "a whole hull stops it");
}

/// Whole ticks, as the room runs them.
fn play(run: &mut Run, held: &Held, ticks: u32) {
    for _ in 0..ticks {
        run.player.hp = 100.;
        run.step_by(DT, held);
    }
}

#[test]
fn its_key_puts_it_in_the_hand_where_the_trigger_works_it_and_never_the_gun() {
    let mut run = beside(false);
    run.command(Command::Utility);
    assert!(!run.tool_up(), "nobody has handed them one");
    run.tool = Some(Carried::new(1));
    let (hull, rounds) = (run.vehicles[0].hp, run.ammo.clone());
    play(&mut run, &Held { interact: true, ..Held::default() }, 60);
    assert!((run.vehicles[0].hp - hull).abs() < 1e-9, "Use no longer mends");
    run.command(Command::Utility);
    play(&mut run, &Held { aim: true, ..working() }, 90);
    assert!(run.tool_up() && run.vehicles[0].hp > hull + 1.);
    assert_eq!(run.ammo, rounds, "the gun is put by");
    assert!(run.aim < 1e-9 && run.trace.is_none());
    let mended = run.vehicles[0].hp;
    run.command(Command::Utility);
    play(&mut run, &working(), 60);
    assert!(!run.tool_up() && (run.vehicles[0].hp - mended).abs() < 1e-9);
    assert_ne!(run.ammo, rounds, "the trigger is the gun's again");
}

#[test]
fn a_gun_or_the_blade_takes_its_place_at_once_and_a_frag_only_for_the_throw() {
    for command in [Command::Switch, Command::Primary, Command::Reload, Command::Quick, Command::Blade] {
        let mut run = beside(true);
        play(&mut run, &working(), 30);
        run.command(command);
        assert!(!run.tool_up(), "{command:?}");
        let stops = |event: &crate::Event| matches!(event, crate::Event::Fx { name: "utility.stop", .. });
        assert_eq!(run.events.iter().filter(|&event| stops(event)).count(), 1);
    }
    let mut run = beside(true);
    run.command(Command::Frag);
    let hull = run.vehicles[0].hp;
    play(&mut run, &working(), 20);
    assert!(run.action == Action::Frag && (run.vehicles[0].hp - hull).abs() < 1e-9);
    play(&mut run, &working(), 200);
    assert!(run.tool_up() && run.vehicles[0].hp > hull);
}

#[test]
fn an_enemy_hull_is_left_as_it_is() {
    let mut run = beside(true);
    run.vehicles[0].hostile = true;
    assert!(hold(&mut run, &working(), 120).abs() < 1e-9);
}

#[test]
fn a_wreck_between_the_hand_and_a_damaged_hull_blocks_the_drill() {
    let mut run = beside(true);
    let car = run.vehicles[0];
    let [x, _, z] = car.point([-2.1, 0., -4.]);
    (run.player.x, run.player.y, run.player.z) = (x, 1.6, z);
    assert_eq!(run.mendable(), Some(car.id));
    let wreck = run.field(Frame::Panther, None, car.point([-2.65, 0., -1.1]), car.yaw);
    run.car(wreck).unwrap().wrecked = Some(run.t);
    assert_eq!(run.mendable(), None);
    assert_eq!(hold(&mut run, &working(), 60), 0.);
}

#[test]
fn a_running_drill_needs_fresh_contact_on_the_next_hull() {
    let mut run = beside(true);
    let car = run.vehicles[0];
    let second = run.field(Frame::Panther, None, car.point([-5., 0., 0.]), car.yaw);
    run.car(second).unwrap().hp = car.hp;
    let contact = |run: &Run| run.tool.unwrap().contact(run.soldier);
    assert!(hold(&mut run, &working(), 22) > 0.);
    assert_eq!(contact(&run), Some(DT));
    let [x, _, z] = car.point([-2.8, 0., 0.]);
    (run.player.x, run.player.z) = (x, z);
    assert_eq!(run.mendable(), Some(second));
    hold(&mut run, &working(), 21);
    assert_eq!(contact(&run), None);
    assert_eq!(run.vehicle(second).unwrap().hp, car.hp);
    assert!(run.state_json().contains(r#""contact":null"#));
    run.mend(&working());
    assert_eq!(contact(&run), Some(DT));
    assert!(run.vehicle(second).unwrap().hp > car.hp);
    run.put_by();
    assert_eq!(contact(&run), None);
    assert_eq!(run.tool.unwrap().tool.ticks(), 0);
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
fn it_has_to_be_carried_and_in_the_hand() {
    assert!(hold(&mut beside(false), &working(), 120).abs() < 1e-9, "no tool");
    let mut run = beside(true);
    run.put_by();
    assert!(hold(&mut run, &working(), 120).abs() < 1e-9, "put by");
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
fn one_key_hands_over_what_the_slot_shows_where_the_opening_leaves_both_in_it() {
    let mut run = beside(true);
    run.put_by();
    assert_eq!(slot(&run), "repairTool");
    run.profile.haul.field.medkit[0] = 1;
    run.player.hp = 60.;
    assert_eq!(slot(&run), "repairTool", "a small wound waits for the hull");
    run.command(Command::Utility);
    assert!(run.tool_up() && run.patch.is_none());
    run.player.hp = 20.;
    assert_eq!(slot(&run), "repairTool", "in the hand");
    run.command(Command::Utility);
    assert_eq!((run.tool_up(), slot(&run)), (false, "medkit"), "badly hurt");
    run.command(Command::Utility);
    assert!(run.patch.is_some() && !run.tool_up());
    run.patch = None;
    (run.player.hp, run.vehicles[0].hp) = (100., Frame::Panther.hull());
    assert_eq!(slot(&run), "medkit", "nothing to mend");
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

#[test]
fn a_full_hp_vehicle_with_collision_damage_uses_the_same_drill_and_engagement() {
    use crate::vehicle::roam::Roam;
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let mut run = beside(true);
        let mut gear = Roam::new(frame.standard(), 0);
        gear.condition.sides = [1., 0.6, 0., 0.];
        let car = &mut run.vehicles[0];
        car.roam = Some(gear);
        car.frame = frame;
        car.full = frame.hull();
        car.hp = car.full;
        car.turret.spent = 3;
        let id = car.id;
        let panel = |run: &Run| run.vehicles[0].roam.unwrap().condition.sides[0];
        assert_eq!(run.mendable(), Some(id));
        hold(&mut run, &Held { interact: true, mend: true, ..Held::default() }, 120);
        assert_eq!(panel(&run), 1.);
        hold(&mut run, &working(), 21);
        assert_eq!(panel(&run), 1., "the brace is still required for panels");
        hold(&mut run, &working(), 22);
        let progress = panel(&run);
        assert!((0.5..0.9).contains(&progress));
        assert!(run.state_json().contains(r#""bent":true"#));
        hold(&mut run, &Held::default(), 30);
        hold(&mut run, &working(), 21);
        assert_eq!(panel(&run), progress, "release and brace preserve completed work");
        hold(&mut run, &working(), 100);
        assert_eq!(run.mendable(), None);
        assert_eq!(panel(&run), 0.);
        assert_eq!(run.vehicles[0].turret.spent, 3);
        assert_eq!(run.vehicles[0].hp, frame.hull());
    }
}
