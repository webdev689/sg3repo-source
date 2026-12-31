//! Exercise the real survey reader, deployment, open terrain, orders and reserves.
use super::*;
use crate::Input;
use crate::conquest::tests::deployed;
use crate::front::tests::{map, orders};
use crate::operation::Operation;

const POST: Point = [-96., -30.];

#[test]
fn only_admitted_attackers_spend_a_live_source_and_never_the_mission_pack() {
    let mut run = deployed(&mut map(), &orders(false, 1, Some(1)));
    let front = run.front.take().expect("garrison");
    run.with_operation(|op, run| {
        let Operation::Sortie(sortie) = op else { panic!("open operation") };
        let plan = sortie.survey.as_ref().expect("survey").planned_posts(run.land.as_ref().expect("field"), sortie);
        assert_eq!(plan, [POST]);
        assert!(front.posts().eq([(POST, true)]));
        let camp = sortie.satellite().expect("nest");
        let before = sortie.available(camp);
        assert!(before >= 8);
        let landing = run.player;
        [run.player.x, run.player.z] = POST;
        sortie.intercept(run, POST, 1, &front);
        assert_eq!(sortie.available(camp), before, "the nearby commander vetoed the entire approach");
        assert!(run.host.is_empty());
        run.player = landing;
        sortie.raids.push(1.);
        sortie.intercept(run, POST, 1, &front);
        assert_eq!(sortie.available(camp), before);
        assert!(run.host.is_empty());
        sortie.raids.clear();
        sortie.intercept(run, POST, 1, &front);
        let sent = run.host.len() as u32;
        assert_eq!(sent, 6);
        assert_eq!(sortie.available(camp) + sent, before);
        assert_eq!(sortie.room(run) + sent, sortie.rules().most as u32);
        assert!(sortie.room(run) >= sortie.rules().pack);
        assert!(run.host.iter().all(|foe| !sortie.hunting(foe)));
        sortie.spend(camp, before - sent - 2);
        sortie.intercept(run, POST, 1, &front);
        assert_eq!(run.host.len() as u32, sent, "two reserves cannot form another attack");
        assert_eq!(sortie.available(camp), 2);
        sortie.camps[0].cleared = Some(1.);
        assert_eq!(sortie.available(camp), 0);
    });
}

#[test]
fn the_roaming_guardian_is_unique_seeded_and_yields_to_hunt() {
    let mut packet = orders(false, 2, Some(3));
    packet[4..8].copy_from_slice(&4_u32.to_le_bytes());
    let mut run = deployed(&mut map(), &packet);
    // Replace the classic machine with Hunt's three workstations while keeping its
    // survey, seed and satellite. The reserved guardian has not been called yet.
    let jobs = [0x4f52_4452_i32, Order::Hunt as i32, 3, 3, 24000, 0, 3, -24000, 0, 3, 0, 62000];
    packet.splice(16 * 4..20 * 4, jobs.into_iter().flat_map(i32::to_le_bytes));
    let mut hunt = deployed(&mut map(), &packet);
    hunt.tick(&Input::default());
    assert!(hunt.host.iter().all(|foe| foe.kind != Kind::Bulwark));

    let mut repeat = run.clone();
    for field in [&mut run, &mut repeat] {
        field.tick(&Input::default());
    }
    assert_eq!(run.fingerprint(), repeat.fingerprint());
    let guardian = run.host.iter().find(|foe| foe.kind == Kind::Bulwark).expect("rare patrol");
    let id = guardian.id;
    let start = [guardian.x, guardian.z];
    let goal = run.front.as_ref().expect("garrison").guard_route(guardian).expect("outbound");
    assert!(apart(start, goal) > 40.);
    assert!(!run.state_json().contains("wanderer"));
    for _ in 0..240 {
        run.tick(&Input::default());
    }
    let guardian = run.host.iter().find(|foe| foe.id == id).expect("same guardian");
    assert!(apart([guardian.x, guardian.z], goal) + 6. < apart(start, goal));
    assert_eq!(run.host.iter().filter(|foe| foe.kind == Kind::Bulwark).count(), 1);
    let x = guardian.x + (goal[0] - guardian.x) * 0.1;
    let z = guardian.z + (goal[1] - guardian.z) * 0.1;
    run.reset_player(z, x);
    run.player.motion.height = run.grade(x, z);
    run.player.y += run.player.motion.height;
    run.host.iter_mut().find(|foe| foe.id == id).expect("guardian").cool = crate::tables::LOCK;
    run.tick(&Input::default());
    let guardian = run.host.iter().find(|foe| foe.id == id).expect("same guardian");
    assert!(guardian.wind && guardian.volley.is_some(), "a real target interrupts the patrol with a locked strike");
    let front = run.front.take().expect("garrison");
    run.with_operation(|op, run| {
        let Operation::Sortie(sortie) = op else { panic!("open operation") };
        let at = sortie.satellite().expect("nest");
        let reserve = sortie.available(at);
        assert!(sortie.satellite_guard(run, at, 3, &front).is_none());
        assert_eq!(sortie.available(at), reserve);
    });
}
