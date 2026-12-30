//! Additional columns and seat handoffs use the same range, ground and live vehicles as the old rules.
use super::*;
use crate::conquest::crew::Mark;
use crate::tick::DT;
use crate::traversal::Motion;
use crate::vehicle::seats::Chair;

fn expand(fight: &mut Conquest) {
    fight.theater.enabled = true;
    fight.theater.roles = alloc::vec![0, 1, 2, 3, 6];
    fight.theater.variant = 0;
}

fn at_door(run: &mut Run, id: u32) {
    let hull = car(run, id);
    let [x, _, z] = hull.point([hull.frame.size()[0] + 0.8, 0., 0.]);
    stand(run, [x, z]);
    run.player.motion = Motion::standing(0.);
    run.player.y = 1.61;
}

#[test]
fn both_normal_armies_field_two_panthers_and_walkers_without_sharing_a_pad() {
    let (mut run, _) = range(Frame::Panther, false);
    change(&mut run, |fight, run| {
        expand(fight);
        run.vehicles.clear();
        let posts: Vec<_> = fight.posts.iter().map(|post| post.at).collect();
        fight.armour = Armour::new(&[], &posts, true);
        for seconds in [6., 21., 30., 55.] {
            run.t = seconds;
            fight.t = seconds;
            fight.send_vehicles(run, DT);
            run.t += LANDS + 0.1;
            fight.land_vehicles(run);
        }
        for hostile in [false, true] {
            for frame in [Frame::Panther, Frame::Mastiff] {
                let count = run.vehicles.iter().filter(|car| car.hostile == hostile && car.frame == frame).count();
                assert_eq!(count, 2, "{frame:?} hostile={hostile}");
            }
        }
        for (i, car) in run.vehicles.iter().enumerate() {
            assert!(run.vehicles[..i].iter().all(|other| !car.crowds(other)));
        }
    });
}

#[test]
fn a_blocked_reserve_retries_without_spending_a_hull_or_reopening_the_first_walker() {
    for (time, frame, slot) in [(30., Frame::Panther, 0), (55., Frame::Mastiff, 1)] {
        let (mut run, _) = range(Frame::Panther, false);
        change(&mut run, |fight, run| {
            expand(fight);
            run.t = time;
            fight.t = time;
            fight.armour.walkers[0] = true;
            fight.reinforce_column(run, Side::Ours, 0);
            let drop = fight.armour.falls[0];
            assert_eq!(drop.arms.frame(), frame);
            stand(run, drop.spot);
            run.t += LANDS + 0.1;
            fight.land_vehicles(run);
            assert_eq!(fight.armour.column.issued[0], [0, 0]);
            assert!(fight.armour.walkers[0]);
            assert_eq!(run.vehicles.len(), 1);

            stand(run, FAR);
            run.t += 2.1;
            fight.t = run.t;
            fight.reinforce_column(run, Side::Ours, 0);
            run.t += LANDS + 0.1;
            fight.land_vehicles(run);
            assert_eq!(fight.armour.column.issued[0][slot], 1);
            assert_eq!(run.vehicles[1].frame, frame);
            assert_eq!(run.vehicles[1].arms(), Some(drop.arms), "a blocked landing must not reroll the weapon");
        });
    }
}

#[test]
fn an_inbound_supply_panther_cannot_give_its_cargo_to_an_existing_escort() {
    let (mut run, id) = range(Frame::Panther, false);
    change(&mut run, |fight, run| {
        expand(fight);
        fight.t = 31.;
        fight.freight(run);
        fight.freight(run);
        assert!(fight.delivery_to(id).is_none());
        assert_eq!(fight.armour.falls.len(), 1);
        run.t += LANDS + 0.1;
        fight.land_vehicles(run);
        let truck = run.vehicles.last().unwrap();
        assert_ne!(truck.id, id);
        assert!(truck.racked());
        assert_eq!(truck.rounds(), [8, 8]);
        assert!(fight.delivery_to(truck.id).is_some());
        assert!(!fight.panther_room(run, Side::Ours));
        assert!(!fight.rear_seats(truck));
    });
}

#[test]
fn an_enemy_panther_must_be_abandoned_and_cleared_before_its_gear_changes_hands() {
    let (mut run, id) = range(Frame::Panther, false);
    at_door(&mut run, id);
    change(&mut run, |fight, run| {
        expand(fight);
        let hull = run.car(id).unwrap();
        hull.hostile = true;
        hull.turret.spent = 12;
        hull.hp = hull.full * 0.18;
        let damaged = hull.hp;
        let mut team = fight.armour.crews[0];
        team.side = Side::Theirs;
        fight.armour.crews[0] = team;
        assert_eq!(fight.mount(run), None);
        for _ in 0..150 {
            run.t += DT;
            fight.drives_on(run, &mut team, DT);
        }
        fight.armour.crews[0] = team;
        assert!(team.abandoned.is_some() && team.out);
        assert_eq!(team.seats(run, &car(run, id)), 0);
        assert!(!run.host.is_empty());
        at_door(run, id);
        run.host[0].x = run.player.x;
        run.host[0].z = run.player.z;
        assert!(fight.mount(run).is_none());
        run.host.clear();
        assert_eq!(fight.mount(run), Some(id));
        let before = fight.armies[1].strength;
        fight.commandeer(run, id);
        assert_eq!(run.gunner.unwrap().car, id);
        let captured = car(run, id);
        assert!(!captured.hostile);
        assert_eq!(fight.armour.crews[0].seats(run, &captured), 1);
        assert_eq!(captured.hp, damaged);
        assert_eq!(captured.turret.spent, 12);
        assert_eq!(before - fight.armies[1].strength, costs(Frame::Panther));
        fight.dismount(run);
        assert!(run.gunner.is_none());
        assert!(captured.gap(run.player.x, run.player.z) > 0.3);
        let team = fight.armour.crews[0];
        assert_eq!(team.seats(run, &captured), 0);
        run.t = team.handoff + DT;
        assert_eq!(team.seats(run, &captured), 3);
        assert_eq!(fight.mount(run), Some(id));
        fight.commandeer(run, id);
        assert_eq!(before - fight.armies[1].strength, costs(Frame::Panther));
        assert_eq!(run.gunner.unwrap().car, id);
    });
}

#[test]
fn boarding_reports_the_seats_that_will_be_available_after_taking_command() {
    for (frame, seats) in [(Frame::Panther, 2.), (Frame::Meerkat, 0.)] {
        let (mut run, id) = range(frame, false);
        at_door(&mut run, id);
        change(&mut run, |fight, run| {
            expand(fight);
            if frame == Frame::Panther {
                fight.armour.crews[0].abandoned = Some(run.t - GETS_OUT);
                fight.armour.crews[0].out = true;
                assert!(!fight.rear_seats(&car(run, id)));
            }
            assert_eq!(fight.mount(run), Some(id));
            let mut text = crate::json::Text::default();
            let mut out = Writer::new(&mut text);
            out.open("", "{");
            fight.write_board(run, &mut out);
            out.close("}");
            let state = crate::json::parse(&text.0).unwrap();
            assert_eq!(state.get("board").unwrap().get("seats").unwrap().number(), Some(seats));
            fight.commandeer(run, id);
            assert_eq!(fight.rear_seats(&car(run, id)), seats > 0.);
        });
    }
}

#[test]
fn a_panther_stops_firing_when_the_target_crew_abandons_its_hull() {
    let (mut run, id) = range(Frame::Panther, false);
    let mut team = crew(&run, id);
    change(&mut run, |fight, run| {
        expand(fight);
        let hull = car(run, id);
        let mut target = Vehicle::new(id + 1, Frame::Panther, None, [hull.x, 0., hull.z - 40.], 0.);
        target.hostile = true;
        run.vehicles.push(target);
        let mut enemy = team;
        enemy.id = target.id;
        enemy.side = Side::Theirs;
        fight.armour.crews.push(enemy);
        team.looks = 0.;
        fight.crew_fires(run, &mut team, DT);
        assert_eq!(team.mark, Some(Mark::Hull(target.id)));
        team.duty = Duty::Fire;
        team.age = 0.9;
        fight.armour.crews.last_mut().unwrap().abandoned = Some(run.t);
        fight.crew_fires(run, &mut team, DT);
        assert_eq!(team.duty, Duty::Hold);
        assert_eq!(team.mark, None);
        assert_eq!(car(run, id).turret.spent, hull.turret.spent);
    });
}

#[test]
fn a_panther_crew_stops_a_burst_when_a_smoke_screen_breaks_contact() {
    let (mut run, id) = range(Frame::Panther, false);
    let mut team = crew(&run, id);
    change(&mut run, |fight, run| {
        expand(fight);
        let hull = car(run, id);
        let mut target = Vehicle::new(id + 1, Frame::Panther, None, [hull.x, 0., hull.z - 40.], 0.);
        target.hostile = true;
        run.vehicles.push(target);
        team.mark = Some(Mark::Hull(target.id));
        team.duty = Duty::Fire;
        team.age = 0.9;
        let spent = hull.turret.spent;
        fight.wreck_smoke(777, Side::Ours, [hull.x, 0., hull.z - 20.]);
        fight.crew_fires(run, &mut team, DT);
        assert_eq!(team.duty, Duty::Hold);
        assert_eq!(team.mark, None);
        assert_eq!(car(run, id).turret.spent, spent);
    });
}

#[test]
fn the_field_panther_keeps_the_gun_for_the_player_and_releases_its_rear_passenger() {
    let (mut run, id) = range(Frame::Panther, false);
    manned(&mut run, id);
    change(&mut run, |fight, _| expand(fight));
    let kit = crate::armory::Loadout::new(Gun::Jovian, 0, 0).unwrap();
    run.muster(&crate::squad::Kits { mates: alloc::vec![kit], ..Default::default() });
    run.stand_in(1);
    at_door(&mut run, id);
    run.stand_back();
    for _ in 0..240 {
        run.t += DT;
        run.tick_squad(false, DT);
        if run.riders().next().is_some() {
            break;
        }
    }
    assert!(run.riders().any(|(_, car, chair)| car == id && matches!(chair, Chair::Left | Chair::Right)));
    assert_eq!(run.gunner.unwrap().chair, Chair::Gun);
    change(&mut run, |fight, run| fight.dismount(run));
    run.tick_squad(false, DT);
    assert!(run.gunner.is_none() && run.riders().next().is_none());
    let mate = run.body(1).unwrap();
    assert!(car(&run, id).gap(mate.x, mate.z) > 0.3);
}

#[test]
fn taking_a_gun_inherits_the_crews_reload_and_what_is_left_of_its_rounds() {
    let (mut run, id) = range(Frame::Meerkat, false);
    let mut gunner = crew(&run, id);
    gunner.duty = Duty::Warn;
    gunner.age = 2.;
    gunner.aim = car(&run, id).point([0., 1., -42.]);
    change(&mut run, |fight, run| fight.crew_fires(run, &mut gunner, 1. / 60.));
    assert_eq!(gunner.duty, Duty::Open);
    assert_eq!(car(&run, id).turret.spent, 1, "the crew's own shell");
    manned(&mut run, id);
    assert!(run.pull(id).is_none());
    quiet(&mut run, 2., FIRE);
    assert_eq!(car(&run, id).turret.spent, 2);
}

#[test]
fn every_loadout_reaches_both_armies_without_changing_the_opening_escort() {
    use crate::vehicle::arms::Arms;
    let (mut run, _) = range(Frame::Panther, false);
    change(&mut run, |fight, run| {
        expand(fight);
        run.vehicles.clear();
        fight.armour.crews.clear();
        for side in Side::BOTH {
            assert_eq!(fight.next_arms(run, side, Frame::Panther), Arms::Roof);
            for (frame, choices) in [
                (Frame::Meerkat, &[Arms::Cannon, Arms::Autocannon, Arms::Launcher][..]),
                (Frame::Mastiff, &[Arms::Machine, Arms::Repeater, Arms::Siege, Arms::Salvo][..]),
            ] {
                let home = if side == Side::Ours { 0 } else { fight.posts.len() - 1 };
                for n in 0..choices.len() {
                    let arms = choices[(n + side as usize) % choices.len()];
                    assert!(fight.dispatch(run, frame, side, home, None));
                    assert_eq!(fight.armour.falls[0].arms, arms);
                    assert_ne!(fight.next_arms(run, side, frame), arms);
                    run.t += LANDS + 0.1;
                    fight.land_vehicles(run);
                    let vehicle = run.vehicles.pop().expect("a landed hull");
                    let crew = fight.armour.crews.pop().expect("a crew");
                    assert_eq!(vehicle.id, crew.id);
                    assert_eq!(vehicle.hostile, side == Side::Theirs);
                    assert_eq!(vehicle.arms(), Some(arms));
                    assert_eq!(crew.gear.or(vehicle.roam).unwrap().arms, arms);
                    assert_eq!(vehicle.rounds(), [arms.stock(1); 2]);
                }
            }
        }
    });
}

#[test]
fn a_carrier_has_a_wheel_and_finite_crates_even_when_command_changes() {
    use crate::vehicle::arms::Arms;
    let (mut run, id) = range(Frame::Panther, false);
    change(&mut run, |fight, run| {
        expand(fight);
        assert_eq!(fight.next_arms(run, Side::Ours, Frame::Panther), Arms::Rack);
        let crew = &mut fight.armour.crews[0];
        crew.gear.as_mut().unwrap().arms = Arms::Rack;
        let car = run.car(id).unwrap();
        car.field_arms = Some(Arms::Rack);
        car.turret.spent = 3;
        assert!(!car.fire(24.));
        assert_eq!(car.rounds(), [5, 8]);
    });
    at_door(&mut run, id);
    change(&mut run, |fight, run| fight.commandeer(run, id));
    let seat = run.gunner.expect("a carrier can be driven");
    assert_eq!(seat.chair, Chair::Wheel);
    assert!(!seat.guns(&car(&run, id)));
    assert!(run.riding());
    run.leave_gun();
    run.car(id).unwrap().turret.spent = 8;
    quiet(&mut run, 0.1, Held::default());
    assert!(crew(&run, id).gear.is_some());
    assert!(crew(&run, id).empty.is_none());
    assert_eq!(car(&run, id).rounds(), [0, 8]);
}
