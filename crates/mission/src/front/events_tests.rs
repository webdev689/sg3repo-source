//! The garrison, ordinary Company inputs and the same rifle and dispatch code used in play.
use super::super::duties::Duty;
use super::super::tests::{map, orders, play, stand};
use super::*;
use crate::armory::Loadout;
use crate::operation::Operation;
use crate::squad::{Commander, Manifest};
use crate::tables::{Gun, Kind};
use crate::tick::DT;
use crate::vehicle::{Frame, Vehicle};
use crate::{Input, Options, Profile};
use alloc::vec::Vec;

#[test]
fn a_detached_pair_walks_fights_and_returns_to_the_same_garrison() {
    let mut run = play(false, 1, 0);
    run.host.clear();
    let mut line = run.front.take().expect("garrison");
    line.t = 35.;
    let home = line.sites[0].at;
    let count = line.friends.len();
    run.with_operation(|op, run| {
        line.update_sites(run, op);
        line.command(run, op);
    });
    let wings: Vec<_> = line
        .details
        .iter()
        .enumerate()
        .filter(|(_, detail)| detail.watch.duty == Duty::Search)
        .map(|(i, _)| i)
        .collect();
    assert_eq!(wings.len(), 2);
    assert!(line.details.iter().any(|detail| detail.home == 0 && detail.watch.duty == Duty::Sentry));
    for step in 0..360 {
        line.t += DT;
        run.t += DT;
        if step % 15 == 0 {
            run.with_operation(|op, run| line.command(run, op));
        }
        line.walkers(&mut run, DT);
    }
    let lead = here(&line.friends[wings[0]]);
    assert!(gap(home, lead) > 10.);
    let victim = run.spawn(Kind::Husk, lead[0] + 7., lead[1], 0.);
    run.host[victim].hp = 100.;
    for _ in 0..120 {
        line.t += DT;
        run.t += DT;
        line.walkers(&mut run, DT);
    }
    assert!(wings.iter().any(|&i| line.friends[i].rifle.is_some_and(|gun| gun.fired.is_some())));
    assert_eq!(run.kills, 0);
    assert!(line.in_contact(&run.host[victim]));
    // A patrol can be halfway along a road with no staffed site near the fight.
    for site in &mut line.sites {
        site.near = 0;
    }
    assert!(line.defended(&run.host[victim]));
    line.sites[0].near = 4;
    line.sites[0].alarm = true;
    run.with_operation(|op, run| line.command(run, op));
    assert!(wings.iter().all(|&i| line.details[i].route == 0));
    assert_eq!(line.friends.len(), count);
    line.sites[0].state = State::Lost;
    line.sites[0].at = lead;
    assert!(line.posts().any(|site| site == (home, false)), "a moving casualty cannot move the post");
}

fn company() -> Run {
    let mut land = map();
    let op = Operation::read(&orders(false, 1, Some(1)), &mut land).expect("open mission");
    let commanders = ["Kestrel", "Marlow", "Hale", "Vaughn"]
        .into_iter()
        .map(|alias| {
            let mut profile = Profile::new_file();
            profile.alias = alias.into();
            profile.starter = Some(Gun::Jovian);
            Commander { profile, kit: Loadout::new(Gun::Jovian, 0, 0), options: Options::default() }
        })
        .collect();
    let manifest = Manifest {
        commanders,
        mates: Vec::new(),
        soldiers: Vec::new(),
        worlds: Default::default(),
        cargo: None,
        minds: Default::default(),
    };
    Run::company(land, op, &manifest, 7).expect("four commanders")
}

#[test]
fn a_returning_commander_can_report_an_actual_approach_once_in_clear_sight() {
    let mut run = company();
    let input = Input::default();
    let all = [Some(&input); 4];
    let mut away = all;
    away[3] = None;
    for _ in 0..180 {
        run.tick_company(all);
    }
    let mut line = run.front.take().expect("garrison");
    let attack = line.events.assault.expect("remote assault");
    // Isolate one reported body to check occlusion and the end of contact.
    run.host.retain(|foe| foe.id == attack.first);
    assert_eq!(run.host.len(), 1);
    let [x, z] = here(&run.host[0]);
    assert!(gap([x, z], line.sites[attack.post].at) > 25.);
    // Losing the disabled hull occupies the local radio while nobody can
    // hear it. That report must not suppress the Company's acknowledgement.
    run.vehicles.clear();
    let observe = |run: &mut Run| {
        run.as_commander(3, |run| {
            stand(run, [x, z + 25.]);
            run.player.yaw = 0.;
            run.player.pitch = -0.04;
        })
    };
    observe(&mut run);
    line.radio = None;
    line.next_update = line.t;
    run.front = Some(line);
    run.tick_company(away);
    assert!(run.front.as_ref().expect("line").reported(attack.post).is_none());
    assert!(matches!(run.front.as_ref().expect("line").radio, Some(("Recovery lost. Hull destroyed", _, Some(_)))));
    observe(&mut run);
    run.vehicles.push(Vehicle::new(800, Frame::Panther, None, [x, 4., z + 12.], 0.));
    run.front.as_mut().expect("line").next_update = 0.;
    run.tick_company(all);
    assert!(run.front.as_ref().expect("line").reported(attack.post).is_none());
    run.vehicles.clear();
    run.front.as_mut().expect("line").next_update = 0.;
    run.tick_company(all);
    let line = run.front.as_ref().expect("line");
    let snapshot = line.reported(attack.post).expect("visible force");
    assert!(line.sites[attack.post].alarm);
    assert!(!line.sites[attack.post].contested);
    assert!(run.state_json().contains("Post warned."));
    assert!(!run.state_json().contains("firstAttacker"));
    run.host[0].x += 1.;
    run.tick_company(all);
    assert_eq!(run.front.as_ref().expect("line").reported(attack.post), Some(snapshot));
    run.host[0].hp = 0.;
    run.tick_company(all);
    let line = run.front.as_ref().expect("line");
    assert!(!line.attacking());
    assert!(!line.sites[attack.post].alarm);
}

#[test]
fn a_wounded_rifleman_withdrawing_to_another_post_cannot_block_future_patrols() {
    let mut run = play(false, 1, 0);
    run.host.clear();
    let mut line = run.front.take().expect("garrison");
    let hurt = line.details.iter().position(|detail| detail.home == 0 && detail.wing).expect("wing");
    line.friends[hurt].hp = line.friends[hurt].full * 0.25;
    line.sites[2].state = State::Held;
    line.t = 12.;
    run.with_operation(|op, run| {
        line.update_sites(run, op);
        line.command(run, op);
        assert_eq!(line.details[hurt].route, 2);
        assert_eq!(line.details[hurt].watch.duty, Duty::Withdraw);
        line.t = 35.;
        line.command(run, op);
    });
    assert_eq!(line.details[hurt].watch.duty, Duty::Withdraw);
    assert!(line.details.iter().any(|detail| detail.home == 0 && detail.watch.duty == Duty::Search));
    assert!(line.details.iter().any(|detail| detail.home == 0 && detail.watch.duty == Duty::Sentry));
}

#[test]
fn survivors_on_the_return_leg_no_longer_warn_the_post() {
    let mut run = play(false, 1, 1);
    for _ in 0..120 {
        run.tick(&Input::default());
    }
    let mut line = run.front.take().expect("garrison");
    let attack = line.events.assault.expect("remote assault");
    let post = line.sites[attack.post].at;
    run.host.retain(|foe| foe.id == attack.first);
    let raider = &mut run.host[0];
    let [x, z] = here(raider);
    [raider.x, raider.z] = post;
    // The first living attacker arriving at the post sends the band back to the nest.
    run.front = Some(line);
    run.tick(&Input::default());
    line = run.front.take().expect("garrison");
    run.vehicles.clear();
    let raider = run.host.iter_mut().find(|foe| foe.id == attack.first).expect("survivor");
    [raider.x, raider.z] = [x, z];
    assert!(live(raider));
    stand(&mut run, [x, z + 25.]);
    run.player.yaw = 0.;
    run.player.pitch = -0.04;
    run.with_operation(|op, run| line.update_sites(run, op));
    assert!(!line.attacking());
    assert!(line.reported(attack.post).is_none());
    assert!(!line.sites[attack.post].alarm);
}

#[test]
fn guardian_deployment_respects_riflemen_still_appearing() {
    let mut packet = orders(false, 2, Some(4));
    packet[4..8].copy_from_slice(&12_u32.to_le_bytes());
    let mut run = crate::conquest::tests::deployed(&mut map(), &packet);
    let mut line = run.front.take().expect("garrison");
    line.muster(&mut run);
    assert!(line.line().next().is_none());
    let deploy = |run: &mut Run, line: &Front| {
        run.with_operation(|op, run| {
            let Operation::Sortie(sortie) = op else { panic!("open operation") };
            let at = sortie.satellite().expect("optional nest");
            sortie.satellite_guard(run, at, line.region, line);
        });
        here(run.host.iter().find(|foe| foe.kind == Kind::Bulwark).expect("guardian"))
    };
    let candidate = deploy(&mut run.clone(), &line);
    let man = &mut line.friends[0];
    [man.x, man.z] = candidate;
    let actual = deploy(&mut run, &line);
    assert!(gap(actual, candidate) > 4.);
}

#[test]
fn a_wanderer_can_close_on_a_target_along_its_patrol_even_while_passing_a_nest() {
    let mut run = play(false, 1, 3);
    run.host.clear();
    let mut line = run.front.take().expect("garrison");
    line.noise(95.);
    run.with_operation(|op, run| line.command(run, op));
    run.front = Some(line);
    stand(&mut run, [60., 30.]);
    run.spawn(Kind::Nest, 10., 30., 0.);
    let index = run.spawn(Kind::Bulwark, 30., 30., 0.);
    let mut guardian = run.host[index].clone();
    assert_eq!(run.guard_mark(&guardian), Some([60., 30.]));
    run.guard(&mut guardian, DT);
    assert_eq!(here(&guardian), [30., 30.], "a fixed sentry still keeps to its nest");
    run.front.as_mut().expect("garrison").events.patrol = Some((guardian.id, [[60., 30.], [14., 30.]]));
    run.guard(&mut guardian, DT);
    assert!(guardian.x > 30.);
    // Away from every nest, the same pursuit limit still applies to the route.
    [guardian.x, guardian.z] = [60., 47.];
    stand(&mut run, [60., 77.]);
    assert_eq!(run.guard_mark(&guardian), Some([60., 77.]));
    run.guard(&mut guardian, DT);
    assert_eq!(here(&guardian), [60., 47.]);
}
