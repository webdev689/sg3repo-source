//! What an army's crew does with a vehicle that has nothing left to fire.
use super::*;

fn drained(run: &mut Run, id: u32) {
    change(run, |_, run| {
        let car = run.car(id).expect("the vehicle");
        car.turret.spent = car.rounds()[1];
    });
}

/// Ticks with nobody sent to the field, but whoever is on it left there.
fn waits(run: &mut Run, seconds: f64) {
    for _ in 0..(seconds * 60.) as usize {
        change(run, |fight, _| fight.armies.iter_mut().for_each(crate::conquest::army::Army::rest));
        run.player.hp = 100.;
        ticks(run, 1, Held::default());
    }
}

fn soldiers(run: &Run, side: Side) -> usize {
    match side {
        Side::Ours => conquest(run).friends.len(),
        Side::Theirs => run.host.len(),
    }
}

#[test]
fn a_crew_with_no_rounds_left_gets_out_and_its_vehicle_is_destroyed() {
    for (frame, crew) in [(Frame::Panther, 2), (Frame::Meerkat, 2), (Frame::Mastiff, 1)] {
        for side in Side::BOTH {
            let (mut run, id) = with(frame, side, 30.);
            let (before, strength) = (soldiers(&run, side), conquest(&run).armies[side as usize].strength);
            drained(&mut run, id);
            waits(&mut run, GETS_OUT + 0.2);
            assert_eq!(soldiers(&run, side), before + crew, "{frame:?} {side:?}: its crew on foot");
            assert!(car(&run, id).alive());
            waits(&mut run, BLOWS - GETS_OUT);
            assert!(!car(&run, id).alive(), "{frame:?} {side:?}: destroyed");
            assert_eq!(soldiers(&run, side), before + crew, "nobody got out twice");
            assert!(conquest(&run).armies[side as usize].strength <= strength - costs(frame));
        }
    }
}

#[test]
fn every_round_a_crew_fires_comes_out_of_the_vehicles_own() {
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        let (mut run, id) = range(frame, false);
        let foe = Fall { arms: Frame::Panther.standard(), side: Side::Theirs, spot: [140., 160.], yaw: 0., at: run.t };
        change(&mut run, |fight, _| fight.armour.falls.push(foe));
        quiet(&mut run, LANDS + LEAVES + 0.1, Held::default());
        let foe = run.vehicles.last().expect("a target").id;
        for _ in 0..12 * 60 {
            change(&mut run, |_, run| run.car(foe).expect("a target").hp = 90.);
            quiet(&mut run, 1. / 60., Held::default());
        }
        assert!(car(&run, id).turret.spent > 0, "{frame:?}");
    }
}

#[test]
fn a_commander_keeps_an_empty_vehicle_until_they_get_out() {
    let (mut run, id) = with(Frame::Panther, Side::Ours, 30.);
    manned(&mut run, id);
    drained(&mut run, id);
    quiet(&mut run, BLOWS + 1., Held::default());
    assert!(car(&run, id).alive() && run.gunner.is_some());
    quiet(&mut run, 0.6, USE);
    assert!(run.gunner.is_none(), "out of it");
    quiet(&mut run, 0.1, Held::default());
    assert!(conquest(&run).mount(&run).is_none(), "nobody boards what is about to blow up");
    quiet(&mut run, BLOWS + 0.1, Held::default());
    assert!(!car(&run, id).alive());
}

#[test]
fn nobody_boards_a_walker_that_its_pilot_has_left_to_blow_up() {
    for empty in [false, true] {
        let (mut run, id) = range(Frame::Mastiff, false);
        if empty {
            drained(&mut run, id);
            quiet(&mut run, GETS_OUT + 0.2, Held::default());
        }
        let hull = car(&run, id);
        let [x, _, z] = hull.point([hull.frame.size()[0] + 0.8, 0., 0.]);
        stand(&mut run, [x, z]);
        quiet(&mut run, 0.6, USE);
        assert_eq!(run.gunner.is_some(), !empty, "with nothing left to fire: {empty}");
        quiet(&mut run, BLOWS, Held::default());
        assert_eq!(car(&run, id).alive(), !empty);
    }
}
