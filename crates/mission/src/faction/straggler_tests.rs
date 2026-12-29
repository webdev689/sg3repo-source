//! A field site on actual mission ground, well outside the scripted intro's relay yard.
use super::*;
use crate::Options;
use crate::land::{field, ground::Bytes};
use crate::squad::Kits;
use crate::tick::DT;

fn deployment(seed: u32, level: i32, company: usize) -> Run {
    let mut run = Run::at_title(None, Options::default(), seed);
    let mut terrain = field::land(&[]);
    let mut packet = Bytes::default();
    // Landing, exit, a guarded machine, no supply crates, one distant weapon case.
    for word in [
        crate::sortie::FORM,
        1,
        45,
        level,
        0,
        0,
        0,
        0,
        -40000,
        1,
        0,
        -38000,
        0,
        0,
        1,
        0,
        -38000,
        0,
        0,
        1,
        2,
        1,
        42000,
        0,
    ] {
        packet.whole(word);
    }
    let mission = Operation::read(&packet.0, &mut terrain).expect("flat field");
    run.deploy(terrain, mission);
    run.muster(&Kits { mates: field::kits(company), ..Kits::default() });
    run
}

#[test]
fn a_full_local_squad_faces_more_guards_and_still_has_a_caller() {
    for (mates, count) in [(0, 8), (1, 9), (3, 11)] {
        let mut run = deployment(11, 1, mates);
        run.tick(&Default::default());
        let sentries = run.host.iter().filter(|foe| foe.roam.is_some()).collect::<alloc::vec::Vec<_>>();
        assert_eq!(sentries.len(), count);
        assert!(sentries.iter().any(|foe| foe.kind == Kind::Husk && foe.flicker.is_none()));
        if mates == 3 {
            assert!(sentries.iter().any(|foe| foe.flicker.is_some()));
        }
    }
}

#[test]
fn scavengers_are_optional_and_movement_does_not_use_the_relay_yard() {
    let mut selected = None;
    let mut skipped = false;
    for seed in 1..=18 {
        let run = deployment(seed, 1, 0);
        if run.host.iter().any(Enemy::independent) {
            assert_eq!(run.host.len(), 1);
            assert_eq!(run.fingerprint(), deployment(seed, 1, 0).fingerprint());
            selected = Some(run);
        } else {
            skipped = true;
        }
        if selected.is_some() && skipped {
            break;
        }
    }
    assert!(skipped);
    assert!(!deployment(1, 0, 0).host.iter().any(Enemy::independent));
    let mut run = selected.expect("some guarded salvage");
    let mut foe = run.host[0].clone();
    assert!(foe.march.is_none() && foe.roam.is_none());
    assert!(run.state_json().contains("\"straggler\":true"));
    let (x, z) = (foe.x, foe.z);
    (run.player.x, run.player.z) = (x - 9., z);
    for _ in 0..120 {
        run.t += DT;
        foe.cool -= DT;
        foe.age += DT;
        run.rifleman(&mut foe, DT);
        assert!(hypot(&[x - foe.x, z - foe.z]) < 13.);
    }
    assert!(foe.round > 0 || foe.status == Status::Attack);
    let beast = run.hatch(Kind::Husk, Rank::Minor, x + 1., z, 0.);
    run.mark_scavenger();
    assert_eq!(run.host[beast].scavenger, Some(foe.id));
    let mut actor = run.host[beast].clone();
    run.host[0].hp = 0.;
    actor.status = Status::Attack;
    assert!(!run.scavenger_contact(&mut actor, DT));
    assert_eq!(actor.status, Status::Idle);
    assert!(actor.scavenger.is_none());
}
